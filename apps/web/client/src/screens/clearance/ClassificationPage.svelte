<script lang="ts">
  import { collectionSlug, HASH_KINDS, type HashKind, MASK_PATTERNS, type MaskPattern, nameProblem } from '@datahub/contracts/clearance';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import AlertBox from '@datahub/ui/containers/AlertBox.svelte';
  import MenuButton from '@datahub/ui/containers/MenuButton.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Field from '@datahub/ui/primitives/Field.svelte';
  import Segmented from '@datahub/ui/primitives/Segmented.svelte';
  import { Refused } from '../../lib/api.js';
  import type { Catalogue } from '../../lib/catalogue.js';
  import { type ClassificationView, type ClearanceState, formWord, lineWords, linesNaming, MASK_EXAMPLES, maskWord } from '../../lib/clearance.js';
  import { classificationPath, clearancePath, clearanceTestPath, resourcePath, whoSeesPath } from '../../lib/routes.js';
  import ClearanceHistory from './ClearanceHistory.svelte';

  /**
   * One Classification of a Collection, inside the tab Classifications (FR-PL-31, DEC-UX-438): its fields per
   * Resource, each moved to another Classification; whether it is personal data, its mask pattern with an example and
   * its hash, own or linkable; the lines that name it and what they give; and its Danger zone, once it is empty. `common`
   * and `personal-data` are fixed: never renamed or deleted, and their personal data never changes (DEC-PL-19). A new
   * one starts empty. Its History comes from the Log (DEC-PL-35).
   */
  let {
    sees,
    name,
    catalogue,
    go,
    onsaved,
  }: {
    sees: ClearanceState;
    /** The Classification by its name; none for a new one. */
    name: string | undefined;
    catalogue: Pick<Catalogue, 'createClassification' | 'changeClassification' | 'removeClassification' | 'labelFields' | 'clearanceHistory'>;
    go: (path: string) => void;
    onsaved: () => Promise<void> | void;
  } = $props();

  const classification = $derived(name === undefined ? undefined : sees.classifications.find((one) => one.name === name));
  const prefix = $derived(`${collectionSlug(sees.collection.name)}.`);
  const nameOf = (id: string) => sees.resources.find((one) => one.id === id)?.displayName ?? id;
  /** Its History, read again each time the Classification is read again, as after a change. */
  const loadHistory = $derived.by(() => {
    if (!classification) return undefined;
    const of = { classification: classification.name };
    return () => catalogue.clearanceHistory(sees.collection.id, of);
  });
  let historyCount: number | undefined = $state();

  // A new one, or its name and description while they are changed.
  let draftName = $state('');
  let draftDescription = $state('');
  let draftPersonal = $state(false);
  let draftMask: MaskPattern = $state('everything');
  let draftHash: HashKind = $state('own');
  let editing = $state(false);
  let busy = $state(false);
  let problem: string | undefined = $state();
  let asking: 'notPersonal' | 'delete' | undefined = $state();

  /** Its fields, by Resource. */
  const fields = $derived(
    classification
      ? sees.resources.flatMap((resource) => resource.fields.filter((field) => field.labelled && field.classification === classification.name).map((field) => ({ resource, field: field.field })))
      : [],
  );
  const perResource = $derived(
    sees.resources.map((resource) => ({ resource, fields: fields.filter((one) => one.resource.id === resource.id).map((one) => one.field) })).filter((one) => one.fields.length > 0),
  );
  /** Many fields are listed per Resource, as for `common`. */
  const MANY = 12;
  const naming = $derived(classification ? linesNaming(sees.clearances, classification) : []);
  const others = $derived(sees.classifications.filter((one) => one.name !== name));

  function failure(error: unknown): string {
    if (error instanceof Refused && error.code === 'name_taken') return t('classification.nameTaken');
    if (error instanceof Refused && error.code === 'not_empty') return t('classification.notEmpty');
    if (error instanceof Refused && error.code === 'locked') return t('classification.locked');
    return t('classification.failed');
  }

  async function make(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (nameProblem(draftName)) {
      problem = t('classification.name.problem');
      return;
    }
    busy = true;
    problem = undefined;
    try {
      const made = await catalogue.createClassification(sees.collection.id, { name: draftName, description: draftDescription.trim(), personal: draftPersonal, mask: draftMask, hash: draftHash });
      await onsaved();
      go(classificationPath(sees.collection.id, made.name));
    } catch (error) {
      problem = failure(error);
    } finally {
      busy = false;
    }
  }

  async function change(patch: Partial<Pick<ClassificationView, 'name' | 'description' | 'personal' | 'mask' | 'hash'>>): Promise<boolean> {
    if (!classification) return false;
    busy = true;
    problem = undefined;
    try {
      const changed = await catalogue.changeClassification(sees.collection.id, classification.name, patch);
      await onsaved();
      if (changed.name !== classification.name) go(classificationPath(sees.collection.id, changed.name));
      return true;
    } catch (error) {
      problem = failure(error);
      return false;
    } finally {
      busy = false;
      asking = undefined;
    }
  }

  async function rename(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!classification) return;
    if (!classification.fixed && nameProblem(draftName)) {
      problem = t('classification.name.problem');
      return;
    }
    const patch = { ...(classification.fixed || draftName === classification.name ? {} : { name: draftName }), ...(draftDescription.trim() !== classification.description ? { description: draftDescription.trim() } : {}) };
    if (Object.keys(patch).length === 0 || (await change(patch))) editing = false;
  }

  async function remove(): Promise<void> {
    if (!classification) return;
    busy = true;
    problem = undefined;
    try {
      await catalogue.removeClassification(sees.collection.id, classification.name);
      await onsaved();
      go(whoSeesPath(sees.collection.id, 'classifications'));
    } catch (error) {
      problem = failure(error);
    } finally {
      busy = false;
      asking = undefined;
    }
  }

  async function move(resourceId: string, field: string, to: string): Promise<void> {
    busy = true;
    problem = undefined;
    try {
      await catalogue.labelFields(resourceId, [{ field, classification: to }]);
      await onsaved();
    } catch {
      problem = t('classification.failed');
    } finally {
      busy = false;
    }
  }

  function startEditing(): void {
    if (!classification) return;
    draftName = classification.name;
    draftDescription = classification.description;
    editing = true;
  }
</script>

{#snippet maskAndHash(personal: boolean, mask: MaskPattern, hash: HashKind, fixed: boolean, set: { personal: (value: boolean) => void; mask: (value: MaskPattern) => void; hash: (value: HashKind) => void })}
  <Field label={t('classification.column.personal')} group hint={fixed ? (personal ? t('classification.personal.fixedYes') : t('classification.personal.fixedNo')) : t('classification.personal.hint')}>
    {#if fixed}
      <span class="fixed-value">{#if personal}<Icon name="fingerprint-simple" />{/if}{personal ? t('classification.personal.yesAlways') : t('classification.personal.noNever')}</span>
    {:else}
      <Segmented
        options={[
          { value: 'yes', label: t('classification.personal.yes') },
          { value: 'no', label: t('classification.personal.no') },
        ]}
        value={personal ? 'yes' : 'no'}
        onchange={(value) => set.personal(value === 'yes')}
        label={t('classification.column.personal')}
      />
    {/if}
  </Field>
  <Field label={t('classification.column.masked')} group>
    <div class="choices">
      {#each MASK_PATTERNS as pattern (pattern)}
        <label class="choice" class:on={mask === pattern}>
          <input type="radio" name="mask" value={pattern} checked={mask === pattern} onchange={() => set.mask(pattern)} />
          <span>{maskWord(pattern)}</span><span class="example">{MASK_EXAMPLES[pattern]}</span>
        </label>
      {/each}
    </div>
  </Field>
  <Field label={t('classification.column.hashed')} group hint={t('classification.hash.hint')}>
    <div class="choices">
      {#each HASH_KINDS as kind (kind)}
        <label class="choice" class:on={hash === kind}>
          <input type="radio" name="hash" value={kind} checked={hash === kind} onchange={() => set.hash(kind)} />
          <span>{kind}</span><span class="meta">{kind === 'own' ? t('classification.hash.own', { collection: sees.collection.name }) : t('classification.hash.linkable')}</span>
        </label>
      {/each}
    </div>
  </Field>
{/snippet}

<a class="back" href={whoSeesPath(sees.collection.id, 'classifications')}><Icon name="arrow-left" />{t('classification.all')}</a>

{#if name === undefined}
  <form class="new" onsubmit={make}>
    <h2>{t('classification.new')}</h2>
    <p class="meta">{t('classification.new.lead')}</p>
    <Field label={t('classification.name')} hint={t('classification.name.hint')} problem={problem}>
      <span class="named"><span class="prefix">{prefix}</span><input {...NO_PASSWORD_MANAGER} bind:value={draftName} required maxlength="60" /></span>
    </Field>
    <Field label={t('classification.description')}>
      <textarea {...NO_PASSWORD_MANAGER} bind:value={draftDescription} rows="2" maxlength="500"></textarea>
    </Field>
    {@render maskAndHash(draftPersonal, draftMask, draftHash, false, { personal: (value) => (draftPersonal = value), mask: (value) => (draftMask = value), hash: (value) => (draftHash = value) })}
    <p class="meta">{t('classification.new.after')}</p>
    <div class="buttons">
      <Button variant="quiet" onclick={() => go(whoSeesPath(sees.collection.id, 'classifications'))}>{t('classification.cancel')}</Button>
      <Button type="submit" disabled={busy}>{t('classification.make')}</Button>
    </div>
  </form>
{:else if !classification}
  <p class="meta problem" role="alert">{t('classification.notFound')}</p>
{:else}
  <div class="head">
    {#if editing}
      <form class="edit" onsubmit={rename}>
        {#if !classification.fixed}
          <Field label={t('classification.name')} hint={t('classification.name.hint')}>
            <span class="named"><span class="prefix">{prefix}</span><input {...NO_PASSWORD_MANAGER} bind:value={draftName} required maxlength="60" /></span>
          </Field>
        {/if}
        <Field label={t('classification.description')}>
          <textarea {...NO_PASSWORD_MANAGER} bind:value={draftDescription} rows="2" maxlength="500"></textarea>
        </Field>
        <div class="buttons">
          <Button variant="quiet" onclick={() => (editing = false)}>{t('classification.cancel')}</Button>
          <Button type="submit" disabled={busy}>{t('classification.save')}</Button>
        </div>
      </form>
    {:else}
      <h2>
        <Icon name={classification.personal ? 'fingerprint-simple' : 'tag'} />{classification.fullName}
        {#if classification.fixed}<span class="tag" title={t('classification.fixed.title')}><Icon name="lock-simple" />{t('clearance.fixed')}</span>{/if}
        <button type="button" class="pencil" aria-label={t('classification.edit')} title={t('classification.edit')} onclick={startEditing}><Icon name="pencil-simple" /></button>
      </h2>
      <p class="meta">{classification.description || (classification.fixed ? t('classification.fixed.description') : t('classification.description.none'))}</p>
    {/if}
  </div>
  {#if problem}<p class="meta problem" role="alert">{problem}</p>{/if}

  <div class="layout">
    <nav class="parts" aria-label={classification.fullName}>
      <a href={clearanceTestPath(sees.collection.id)}><Icon name="flask" />{t('clearance.tab.test')}</a>
      <a href="#fields"><Icon name="list-bullets" />{t('classification.column.fields')}<span class="count">{classification.fields}</span></a>
      <a href="#mask"><Icon name="asterisk" />{t('classification.maskAndHash')}</a>
      <a href="#named"><Icon name="shield-check" />{t('classification.column.namedIn')}<span class="count">{naming.length}</span></a>
      <a href="#history"><Icon name="clock-counter-clockwise" />{t('clearance.history')}{#if historyCount !== undefined}<span class="count">{historyCount}</span>{/if}</a>
      {#if !classification.fixed}<a href="#danger"><Icon name="warning-octagon" />{t('classification.danger')}</a>{/if}
    </nav>

    <div class="sections">
      <section id="fields">
        <h3>{t('classification.column.fields')}</h3>
        {#if fields.length > MANY}
          <p class="meta">{t('classification.fields.perResource', { count: perResource.length })}</p>
          <table class="list" aria-label={t('classification.column.fields')}>
            <thead><tr><th>Resource</th><th>{t('classification.column.fields')}</th><th></th></tr></thead>
            <tbody>
              {#each perResource as one (one.resource.id)}
                <tr>
                  <td><span class="resource"><Icon name="table" />{one.resource.displayName}</span>{#if !one.resource.published}<span class="meta block">{t('clearance.test.notPublishedShort')}</span>{/if}</td>
                  <td>{t('classification.fields', { count: one.fields.length })}<span class="meta block field">{one.fields.join(' · ')}</span></td>
                  <td><a href={resourcePath(one.resource.id, 'classifications')}>{t('classification.itsColumns')}</a></td>
                </tr>
              {/each}
            </tbody>
          </table>
        {:else if fields.length > 0}
          <table class="list" aria-label={t('classification.column.fields')}>
            <thead><tr><th>{t('classification.notOffered.field')}</th><th>Resource</th><th></th></tr></thead>
            <tbody>
              {#each fields as one (`${one.resource.id}:${one.field}`)}
                <tr>
                  <td><span class="field">{one.field}</span></td>
                  <td><span class="resource"><Icon name="table" />{one.resource.displayName}</span></td>
                  <td>
                    <MenuButton
                      variant="outline"
                      icon="arrow-right"
                      text={t('classification.moveTo')}
                      label={t('classification.moveTo')}
                      caption={t('clearance.label.of', { field: one.field })}
                      choices={others.map((other) => ({ key: other.name, icon: other.personal ? 'fingerprint-simple' : 'tag', label: other.name, run: () => void move(one.resource.id, one.field, other.name) }))}
                    />
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        {:else}
          <p class="meta">{t('classification.fields.none')}</p>
        {/if}
        <p class="meta">{t('classification.fields.note')}</p>
      </section>

      <section id="mask">
        <h3>{t('classification.maskAndHash')}</h3>
        <p class="meta">{t('classification.maskAndHash.lead')}</p>
        {#key asking}
        {@render maskAndHash(classification.personal, classification.mask, classification.hash, classification.fixed, {
          personal: (value) => (value ? void change({ personal: true }) : (asking = 'notPersonal')),
          mask: (value) => void change({ mask: value }),
          hash: (value) => void change({ hash: value }),
        })}
        {/key}
      </section>

      <section id="named">
        <h3>{t('classification.column.namedIn')}</h3>
        <p class="meta">{t('classification.namedIn.lead')}</p>
        {#if naming.length > 0}
          <table class="list" aria-label={t('classification.column.namedIn')}>
            <thead><tr><th>Clearance</th><th>{t('classification.namedIn.line')}</th><th>{t('classification.namedIn.gives')}</th></tr></thead>
            <tbody>
              {#each naming as one, index (index)}
                <tr>
                  <td><a href={clearancePath(sees.collection.id, one.clearance.id)}>{one.clearance.fullName}</a></td>
                  <td>{lineWords(one.line, nameOf)}{#if one.personal}<span class="meta block">{t('clearance.fields.personal')}</span>{/if}</td>
                  <td>{one.line.kind === 'grant' ? formWord(one.line.form) : one.line.kind === 'block' ? t('classification.namedIn.atMost', { form: formWord(one.line.ceiling) }) : ''}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {:else}
          <p class="meta empty"><Icon name="lock-simple" />{t('classification.namedIn.empty')}</p>
        {/if}
      </section>

      <section id="history">
        <h3>{t('clearance.history')}</h3>
        <p class="meta">{t('clearance.history.lead')}</p>
        {#if loadHistory}<ClearanceHistory load={loadHistory} oncount={(count) => (historyCount = count)} />{/if}
      </section>

      {#if !classification.fixed}
        <section id="danger" class="danger">
          <h3>{t('classification.danger')}</h3>
          <p class="meta">{t('classification.danger.lead')}</p>
          <p>{t('classification.delete.text', { count: classification.fields })}</p>
          <Button variant="danger" disabled={classification.fields > 0 || busy} title={classification.fields > 0 ? t('classification.delete.moveFirst', { count: classification.fields }) : undefined} onclick={() => (asking = 'delete')}>
            <Icon name="trash-fill" />{t('classification.delete', { name: classification.fullName })}
          </Button>
          {#if classification.fields > 0}<span class="meta">{t('classification.delete.moveFirst', { count: classification.fields })}</span>{/if}
        </section>
      {/if}
    </div>
  </div>

  {#if asking === 'notPersonal'}
    <AlertBox title={t('classification.notPersonal.title', { name: classification.fullName })} icon="fingerprint-simple" action={t('classification.notPersonal.action')} urgent={false} {busy} onaction={() => void change({ personal: false })} oncancel={() => (asking = undefined)}>
      {t('classification.notPersonal.text')}
    </AlertBox>
  {:else if asking === 'delete'}
    <AlertBox title={t('classification.delete', { name: classification.fullName })} action={t('classification.delete.action')} {busy} onaction={() => void remove()} oncancel={() => (asking = undefined)}>
      {t('classification.delete.confirm')}
    </AlertBox>
  {/if}
{/if}

<style>
  .back { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-small); margin-bottom: 12px; }
  h2 { display: flex; align-items: center; gap: 8px; margin: 0 0 4px; font-size: var(--text-section); font-weight: var(--weight-medium); }
  h3 { margin: 0 0 4px; font-size: var(--text-body); font-weight: var(--weight-medium); }
  .tag { display: inline-flex; align-items: center; gap: 3px; font-size: var(--text-meta); color: var(--text-muted); font-weight: var(--weight-regular); }
  .pencil { all: unset; cursor: pointer; display: inline-flex; color: var(--text-muted); }
  .pencil:focus-visible { outline: 2px solid var(--text-secondary); }
  .head { margin-bottom: 14px; }
  .new, .edit { max-width: 640px; }
  .named { display: flex; align-items: center; gap: 4px; }
  .prefix { color: var(--text-muted); font-family: var(--font-mono); font-size: var(--text-meta); }
  .buttons { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
  .layout { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 24px; }
  .parts { display: flex; flex-direction: column; gap: 2px; position: sticky; top: 0; align-self: start; }
  .parts a { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: var(--radius-sm); color: var(--text-primary); text-decoration: none; font-size: var(--text-small); }
  .parts a:hover { background: var(--tint-hover); }
  .count { margin-left: auto; color: var(--text-muted); font-size: var(--text-meta); }
  section { margin-bottom: 26px; }
  .list { width: 100%; border-collapse: collapse; font-size: var(--text-small); margin: 8px 0; }
  .list th { font-size: var(--text-meta); color: var(--text-muted); font-weight: var(--weight-regular); text-align: left; padding: 6px 8px; }
  .list td { padding: 8px; border-top: 1px solid var(--tint-hover); vertical-align: top; }
  .field, .example { font-family: var(--font-mono); font-size: var(--text-meta); }
  .resource { display: inline-flex; align-items: center; gap: 6px; }
  .block { display: block; }
  .choices { display: flex; flex-wrap: wrap; gap: 8px; }
  .choice { position: relative; display: inline-flex; flex-direction: column; gap: 2px; padding: 8px 12px; border-radius: var(--radius-md); border: 1px solid var(--tint-active); cursor: pointer; font-size: var(--text-small); }
  .choice.on { border-color: var(--secondary-tint); box-shadow: inset 0 0 0 1px var(--secondary-tint); }
  .choice input { position: absolute; opacity: 0; pointer-events: none; }
  .choice:focus-within { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .fixed-value { display: inline-flex; align-items: center; gap: 5px; }
  .empty { display: flex; align-items: center; gap: 6px; }
  .problem { display: block; margin: 8px 0; color: var(--signal-urgent); }
  .danger p { margin: 6px 0; }
</style>
