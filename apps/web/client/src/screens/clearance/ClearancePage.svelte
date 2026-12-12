<script lang="ts">
  import { collectionSlug, type Holder, type Line, nameProblem } from '@datahub/contracts/clearance';
  import type { FilterField } from '@datahub/contracts/row-filter';
  import AlertBox from '@datahub/ui/containers/AlertBox.svelte';
  import Callout from '@datahub/ui/containers/Callout.svelte';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Field from '@datahub/ui/primitives/Field.svelte';
  import Segmented from '@datahub/ui/primitives/Segmented.svelte';
  import { Refused } from '../../lib/api.js';
  import type { Catalogue, LogEntry } from '../../lib/catalogue.js';
  import {
    type ClearanceState,
    type ClearanceView,
    draftProblems,
    givesOf,
    historySentences,
    holdersIn,
    lineWords,
    newLine,
    opensPersonalWide,
    sameHolders,
    sameLines,
    saveSentence,
    type Template,
    templateHolders,
    templateLines,
    type Unsaved,
  } from '../../lib/clearance.js';
  import { filterFieldsOf } from '../../lib/notes.js';
  import { clearancePath, whoSeesPath } from '../../lib/routes.js';
  import { type HolderInfo, holderIcon, holderKey, holderMeta, holderName } from './holders.js';
  import ClearanceHistory from './ClearanceHistory.svelte';
  import LineCard from './LineCard.svelte';
  import LinePick, { type PickItem } from './LinePick.svelte';

  /**
   * One Clearance, inside the tab Clearances (FR-PL-26 to FR-PL-28, DEC-UX-438): its name and its Owner's description,
   * its lines as cards (DEC-UX-441) with what they give, its holders, and its Danger zone. A change is marked, and the
   * governed edit bar says what saving changes, with Test, which shows it before it is saved (DEC-UX-440, DEC-PL-29);
   * opening personal data to All Users or to an application asks first, and the Data Team is told (FR-PL-27). `.owner`
   * keeps its name and holders, `.datateam` is read-only. A new Clearance starts from the whole company, one Group or
   * nothing, none of them picked at first (FR-PL-28, DEC-PL-31). Its History comes from the Log (DEC-PL-35), and says
   * which line or holder each change touched, and how (DEC-PL-42).
   */
  let {
    sees,
    clearanceId,
    catalogue,
    names,
    ownerUnitName,
    groups,
    findPeople,
    unsaved,
    knowHolders,
    go,
    onunsaved,
    onsaved,
  }: {
    sees: ClearanceState;
    /** The Clearance by its ID; none for a new one. */
    clearanceId: string | undefined;
    catalogue: Pick<Catalogue, 'createClearance' | 'changeClearance' | 'removeClearance' | 'resource' | 'clearanceHistory'>;
    names: Readonly<Record<string, HolderInfo>>;
    ownerUnitName: string;
    /** The Groups of the User, to hold a Clearance or to start one from (FR-PL-28). */
    groups: readonly { id: string; name: string }[];
    /** Colleagues by what is typed, from two characters on, to hold a Clearance by name. */
    findPeople: (q: string) => Promise<{ id?: string; name: string; email: string }[]>;
    /** A change not saved yet, from before Test. */
    unsaved: Unsaved | undefined;
    /** Reads who the holders named in its History are, for those `names` does not know yet. */
    knowHolders?: (holders: Holder[]) => void;
    go: (path: string) => void;
    onunsaved: (change: Unsaved | undefined) => void;
    onsaved: () => Promise<void> | void;
  } = $props();

  const clearance = $derived(clearanceId === undefined ? undefined : sees.clearances.find((one) => one.id === clearanceId));
  const prefix = $derived(`${collectionSlug(sees.collection.name)}.`);
  const nameOf = (id: string) => sees.resources.find((one) => one.id === id)?.displayName ?? id;
  /** Its History, read again each time the Clearance is read again, as after a save. */
  const loadHistory = $derived.by(() => {
    if (!clearance) return undefined;
    const of = { clearance: clearance.id };
    return () => catalogue.clearanceHistory(sees.collection.id, of);
  });
  let historyCount: number | undefined = $state();
  const datateam = $derived(clearance?.automatic === 'datateam');
  const owner = $derived(clearance?.automatic === 'owner');

  // What is changed and not saved yet.
  let lines: Line[] = $state([]);
  let holders: Holder[] = $state([]);
  let started = false;
  $effect.pre(() => {
    if (started || !clearance) return;
    started = true;
    const from = unsaved && unsaved.id === clearance.id ? unsaved : undefined;
    lines = structuredClone($state.snapshot(from?.lines ?? clearance.lines)) as Line[];
    holders = structuredClone($state.snapshot(from?.holders ?? clearance.holders)) as Holder[];
  });

  const draft = $derived(clearance ? { ...clearance, lines, holders } : undefined);
  const dirty = $derived(!!clearance && (!sameLines(clearance.lines, lines) || !sameHolders(clearance.holders, holders)));
  const problems = $derived(draft && dirty ? draftProblems(draft, sees) : []);
  const brokenLines = $derived(new Set(problems.flatMap((problem) => ('line' in problem ? [problem.line] : []))));
  const opening = $derived(clearance ? opensPersonalWide(clearance, { holders, lines }, sees) : []);

  let busy = $state(false);
  let problem: string | undefined = $state();
  let asking: 'open' | 'delete' | undefined = $state();
  let editing = $state(false);
  let draftName = $state('');
  let draftDescription = $state('');

  // A new Clearance, or a copy of this one.
  let copying = $state(false);
  let forApplications = $state(false);
  // None is picked at first: All Users is chosen on purpose, never by default (DEC-PL-16, DEC-PL-31).
  let template: Template | 'copy' | null = $state(null);
  let group = $state('');

  /** The fields of a Resource with their types, for the Row filter, read once each. */
  const fieldCache = new Map<string, Promise<FilterField[]>>();
  function fieldsOf(resourceId: string): Promise<FilterField[]> {
    let found = fieldCache.get(resourceId);
    if (!found) {
      found = catalogue.resource(resourceId).then(filterFieldsOf);
      found.catch(() => fieldCache.delete(resourceId));
      fieldCache.set(resourceId, found);
    }
    return found;
  }

  function failure(error: unknown): string {
    if (error instanceof Refused && error.code === 'name_taken') return t('clearance.nameTaken');
    if (error instanceof Refused && error.code === 'problems') return t('clearance.save.problems');
    if (error instanceof Refused && error.code === 'locked') return t('clearance.save.locked');
    return t('clearance.save.failed');
  }

  function changeLine(index: number, line: Line): void {
    lines = lines.map((one, at) => (at === index ? line : one));
  }

  function changedAt(index: number): boolean {
    const before = clearance?.lines[index];
    return !before || JSON.stringify(before) !== JSON.stringify(lines[index]);
  }

  function discard(): void {
    if (!clearance) return;
    lines = structuredClone($state.snapshot(clearance.lines)) as Line[];
    holders = structuredClone($state.snapshot(clearance.holders)) as Holder[];
    problem = undefined;
    onunsaved(undefined);
  }

  function test(): void {
    if (!clearance) return;
    onunsaved(dirty ? { id: clearance.id, fullName: clearance.fullName, holders: $state.snapshot(holders) as Holder[], lines: $state.snapshot(lines) as Line[] } : undefined);
    go(whoSeesPath(sees.collection.id, 'test'));
  }

  async function save(): Promise<void> {
    if (!clearance) return;
    busy = true;
    problem = undefined;
    try {
      const saved = await catalogue.changeClearance(sees.collection.id, clearance.id, {
        ...(sameLines(clearance.lines, lines) ? {} : { lines: $state.snapshot(lines) as Line[] }),
        ...(sameHolders(clearance.holders, holders) || clearance.automatic ? {} : { holders: $state.snapshot(holders) as Holder[] }),
      });
      lines = structuredClone(saved.lines);
      holders = structuredClone(saved.holders);
      onunsaved(undefined);
      await onsaved();
    } catch (error) {
      problem = failure(error);
    } finally {
      busy = false;
      asking = undefined;
    }
  }

  function trySave(): void {
    if (opening.length > 0) asking = 'open';
    else void save();
  }

  async function rename(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!clearance) return;
    if (!owner && nameProblem(draftName)) {
      problem = t('clearance.name.problem');
      return;
    }
    const patch = { ...(owner || draftName === clearance.name ? {} : { name: draftName }), ...(draftDescription.trim() !== clearance.description ? { description: draftDescription.trim() } : {}) };
    if (Object.keys(patch).length === 0) {
      editing = false;
      return;
    }
    busy = true;
    problem = undefined;
    try {
      await catalogue.changeClearance(sees.collection.id, clearance.id, patch);
      await onsaved();
      editing = false;
    } catch (error) {
      problem = failure(error);
    } finally {
      busy = false;
    }
  }

  async function remove(): Promise<void> {
    if (!clearance) return;
    busy = true;
    problem = undefined;
    try {
      await catalogue.removeClearance(sees.collection.id, clearance.id);
      onunsaved(undefined);
      await onsaved();
      go(whoSeesPath(sees.collection.id));
    } catch (error) {
      problem = failure(error);
    } finally {
      busy = false;
      asking = undefined;
    }
  }

  async function make(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (nameProblem(draftName) || draftName === 'owner' || draftName === 'datateam') {
      problem = nameProblem(draftName) ? t('clearance.name.problem') : t('clearance.nameTaken');
      return;
    }
    if (!copying && !forApplications && template === null) {
      problem = t('clearance.template.pick');
      return;
    }
    if (template === 'group' && !group) {
      problem = t('clearance.template.pickGroup');
      return;
    }
    const source = copying ? clearance : undefined;
    busy = true;
    problem = undefined;
    try {
      const made = await catalogue.createClearance(sees.collection.id, {
        name: draftName,
        forApplications: source ? source.forApplications : forApplications,
        description: draftDescription.trim(),
        holders: source ? (source.automatic ? [] : ($state.snapshot(source.holders) as Holder[])) : forApplications ? [] : templateHolders(template as Template, group),
        lines: source ? ($state.snapshot(source.lines) as Line[]) : forApplications ? [] : templateLines(template as Template),
      });
      await onsaved();
      go(clearancePath(sees.collection.id, made.id));
    } catch (error) {
      problem = failure(error);
    } finally {
      busy = false;
    }
  }

  function startEditing(): void {
    if (!clearance) return;
    draftName = clearance.name;
    draftDescription = clearance.description;
    problem = undefined;
    editing = true;
  }

  function startCopy(): void {
    if (!clearance) return;
    draftName = `${clearance.name}-copy`.slice(0, 60);
    draftDescription = clearance.description;
    template = 'copy';
    problem = undefined;
    copying = true;
  }

  // Holders (FR-PL-26)
  let personQuery = $state('');
  let found: { id?: string; name: string; email: string }[] = $state([]);
  let application = $state('');

  const holderItems = $derived.by<PickItem[]>(() => {
    const has = (holder: Holder) => holders.some((one) => holderKey(one) === holderKey(holder));
    const add = (holder: Holder) => () => (holders = [...holders, holder]);
    const items: PickItem[] = [];
    if (!has({ allUsers: true })) items.push({ key: 'all', icon: 'buildings-fill', label: 'All Users', hint: t('clearance.holder.allUsers'), on: false, run: add({ allUsers: true }) });
    const free = groups.filter((one) => !has({ group: one.id }));
    if (free.length > 0) {
      items.push({ section: t('clearance.holder.yourGroups') });
      for (const one of free) items.push({ key: one.id, icon: 'users-three-fill', label: one.name, on: false, run: add({ group: one.id }) });
    }
    return items;
  });

  let searching = 0;
  async function search(q: string): Promise<void> {
    personQuery = q;
    const at = ++searching;
    if (q.trim().length < 2) {
      found = [];
      return;
    }
    try {
      const people = await findPeople(q.trim());
      if (at === searching) found = people.filter((person) => person.id && !holders.some((one) => 'user' in one && one.user === person.id));
    } catch {
      if (at === searching) found = [];
    }
  }

  function addPerson(person: { id?: string; name: string }): void {
    if (!person.id) return;
    holders = [...holders, { user: person.id }];
    localNames = { ...localNames, [holderKey({ user: person.id })]: { name: person.name } };
    personQuery = '';
    found = [];
  }

  function addApplication(event: SubmitEvent): void {
    event.preventDefault();
    const name = application.trim();
    if (!name || holders.some((one) => 'application' in one && one.application === name)) return;
    holders = [...holders, { application: name }];
    application = '';
  }

  /** The names of Users added here, before the page knows them. */
  let localNames: Record<string, HolderInfo> = $state({});
  const allNames = $derived({ ...localNames, ...names });
  const groupNames = $derived(Object.fromEntries(groups.map((one) => [holderKey({ group: one.id }), { name: one.name }])));
  const nameOfHolder = (holder: Holder) => holderName(holder, { ...groupNames, ...allNames });
  /** What each entry of its History says, naming Resources as the Collection has them now, else as the Log kept them. */
  const sayHistory = (entry: LogEntry) => historySentences(entry, { resource: (id) => sees.resources.find((one) => one.id === id)?.displayName, holder: nameOfHolder });
  const firstClearance = $derived(sees.clearances.every((one) => one.automatic !== null));
  const wideNames = $derived(holders.filter((one) => 'allUsers' in one || 'application' in one).map(nameOfHolder).join(', '));
</script>

{#snippet holderChip(holder: Holder, locked: boolean)}
  <span class="holder">
    <Icon name={holderIcon(holder)} /><b>{nameOfHolder(holder)}</b><span class="meta">{holderMeta(holder, allNames, owner)}</span>
    {#if locked}
      <span class="lock" title={t('clearance.holder.locked')}><Icon name="lock-simple" /></span>
    {:else}
      <button type="button" class="x" aria-label={t('clearance.holder.off', { holder: nameOfHolder(holder) })} onclick={() => (holders = holders.filter((one) => holderKey(one) !== holderKey(holder)))}><Icon name="x" /></button>
    {/if}
  </span>
{/snippet}

<a class="back" href={whoSeesPath(sees.collection.id)}><Icon name="arrow-left" />{t('clearance.all')}</a>

{#if clearanceId === undefined || copying}
  <form class="new" onsubmit={make}>
    <h2>{copying && clearance ? t('clearance.copyOf', { name: clearance.fullName }) : firstClearance ? t('clearance.new.first') : t('clearance.new')}</h2>
    <p class="meta">{t('clearance.new.lead')}</p>
    {#if firstClearance && !copying}
      <Callout icon="lock-simple">{t('clearance.first', { ownerUnit: ownerUnitName, collection: sees.collection.name })}</Callout>
    {/if}
    <Field label={t('clearance.name')} hint={t('clearance.name.hint')} {problem}>
      <span class="named"><span class="prefix">{prefix}</span><input {...NO_PASSWORD_MANAGER} bind:value={draftName} required maxlength="60" aria-label={t('clearance.name.after', { prefix })} /></span>
    </Field>
    <Field label={t('clearance.description')} hint={t('clearance.description.hint')}>
      <textarea {...NO_PASSWORD_MANAGER} bind:value={draftDescription} rows="2" maxlength="500"></textarea>
    </Field>
    {#if !copying}
      <Field label={t('clearance.for')} group hint={forApplications ? t('clearance.for.applications') : t('clearance.for.people')}>
        <Segmented
          options={[
            { value: 'people', label: t('clearance.group.people') },
            { value: 'applications', label: t('clearance.group.applications') },
          ]}
          value={forApplications ? 'applications' : 'people'}
          onchange={(value) => (forApplications = value === 'applications')}
          label={t('clearance.for')}
        />
      </Field>
      {#if !forApplications}
        <Field label={t('clearance.start')} group>
          <div class="templates">
            <label class="template" class:on={template === 'company'}>
              <input type="radio" name="template" checked={template === 'company'} onchange={() => (template = 'company')} />
              <span><b>{t('clearance.template.company')}</b><span class="meta block">All Users</span><span class="tline">{lineWords(templateLines('company')[0] as Line, nameOf)}</span></span>
            </label>
            <label class="template" class:on={template === 'group'}>
              <input type="radio" name="template" checked={template === 'group'} onchange={() => (template = 'group')} />
              <span>
                <b>{t('clearance.template.group')}</b><span class="meta block">{t('clearance.template.group.meta')}</span><span class="tline">{lineWords(templateLines('group')[0] as Line, nameOf)}</span>
                {#if template === 'group'}
                  {#if groups.length > 0}
                    <select bind:value={group} aria-label={t('clearance.template.pickGroup')}>
                      <option value="" disabled>{t('clearance.template.pickGroup')}</option>
                      {#each groups as one (one.id)}<option value={one.id}>{one.name}</option>{/each}
                    </select>
                  {:else}
                    <span class="meta block">{t('clearance.template.noGroup')}</span>
                  {/if}
                {/if}
              </span>
            </label>
            <label class="template" class:on={template === 'empty'}>
              <input type="radio" name="template" checked={template === 'empty'} onchange={() => (template = 'empty')} />
              <span><b>{t('clearance.template.empty')}</b><span class="meta block">{t('clearance.template.empty.meta')}</span></span>
            </label>
          </div>
        </Field>
      {/if}
    {:else if clearance}
      <p class="meta">{t('clearance.copy.what', { name: clearance.fullName })}</p>
    {/if}
    <div class="foot">
      <p class="meta">{t('clearance.new.after')}</p>
      <Button variant="quiet" onclick={() => (copying ? (copying = false) : go(whoSeesPath(sees.collection.id)))}>{t('clearance.cancel')}</Button>
      <Button type="submit" disabled={busy}>{t('clearance.make')}</Button>
    </div>
  </form>
{:else if !clearance}
  <p class="meta problem" role="alert">{t('clearance.notFoundOne')}</p>
{:else}
  <div class="head">
    {#if editing}
      <form class="edit" onsubmit={rename}>
        {#if !owner}
          <Field label={t('clearance.name')} hint={t('clearance.name.hint')}>
            <span class="named"><span class="prefix">{prefix}</span><input {...NO_PASSWORD_MANAGER} bind:value={draftName} required maxlength="60" aria-label={t('clearance.name.after', { prefix })} /></span>
          </Field>
        {/if}
        <Field label={t('clearance.description')} hint={t('clearance.description.hint')}>
          <textarea {...NO_PASSWORD_MANAGER} bind:value={draftDescription} rows="2" maxlength="500"></textarea>
        </Field>
        <div class="buttons">
          <Button variant="quiet" onclick={() => (editing = false)}>{t('clearance.cancel')}</Button>
          <Button type="submit" disabled={busy}>{t('clearance.save')}</Button>
        </div>
      </form>
    {:else}
      <div class="title">
        <h2>
          <Icon name={holderIcon(clearance.holders[0] ?? (clearance.forApplications ? { application: '' } : { group: '' }))} />
          <span><span class="prefix-title">{prefix}</span>{clearance.name}</span>
          {#if clearance.automatic === 'owner'}<span class="tag"><Icon name="sparkle" />{t('clearance.automatic')}</span>{/if}
          {#if datateam}<span class="tag"><Icon name="lock-simple" />{t('clearance.fixed')}</span>{/if}
          {#if !datateam}<button type="button" class="pencil" aria-label={t('clearance.edit')} title={t('clearance.edit')} onclick={startEditing}><Icon name="pencil-simple" /></button>{/if}
        </h2>
        <p class="meta">{clearance.description || (owner ? t('clearance.owner.description') : datateam ? t('clearance.datateam.description') : t('clearance.description.none'))}</p>
      </div>
      {#if !datateam}
        <div class="actions">
          <Button variant="outline" onclick={test}><Icon name="flask" />{t('clearance.tab.test')}</Button>
          <Button variant="outline" onclick={startCopy}><Icon name="copy" />{t('clearance.duplicate')}</Button>
        </div>
      {/if}
    {/if}
  </div>
  {#if problem}<p class="meta problem" role="alert">{problem}</p>{/if}

  {#if dirty}
    <div class="gov-edit" role="region" aria-label={t('clearance.save.region')}>
      <p>
        <b>{saveSentence(clearance, { ...clearance, lines, holders })}</b>
        {#if opening.length > 0}{t('clearance.save.opens', { classifications: opening.join(', '), holders: wideNames })}{/if}
        {#if problems.length > 0}<span class="block">{t('clearance.save.broken', { count: problems.length })}</span>{/if}
        <span class="log"><Icon name="shield-check-fill" />{t('clearance.save.log')}</span>
      </p>
      <button type="button" class="quiet" onclick={test}><Icon name="flask" />{t('clearance.tab.test')}</button>
      <button type="button" class="quiet" onclick={discard}>{t('clearance.discard')}</button>
      <Button disabled={busy || problems.length > 0} onclick={trySave}>{t('clearance.save')}</Button>
    </div>
  {/if}

  <div class="layout">
    <nav class="parts" aria-label={clearance.fullName}>
      <a href="#lines"><Icon name="list-checks" />{t('clearance.column.lines')}<span class="count">{lines.length}</span></a>
      <a href="#holders"><Icon name="users-three-fill" />{t('clearance.holders')}<span class="count">{holders.length}</span></a>
      <a href="#history"><Icon name="clock-counter-clockwise" />{t('clearance.history')}{#if historyCount !== undefined}<span class="count">{historyCount}</span>{/if}</a>
      {#if !clearance.automatic}<a href="#danger"><Icon name="warning-octagon" />{t('clearance.danger')}</a>{/if}
    </nav>

    <div class="sections">
      <section id="lines">
        <h3>{t('clearance.column.lines')}</h3>
        <p class="meta">{t('clearance.lines.lead')}</p>
        <p class="gives"><b>{t('clearance.gives.label')}</b> {givesOf({ automatic: clearance.automatic, lines }, nameOf)} <span class="meta">{t('clearance.gives.by')}</span></p>
        <div class="lines">
          {#each lines as line, index (index)}
            <LineCard
              {line}
              {sees}
              readonly={datateam}
              changed={changedAt(index)}
              broken={brokenLines.has(index)}
              {fieldsOf}
              onchange={(next) => changeLine(index, next)}
              onremove={() => (lines = lines.filter((_, at) => at !== index))}
            />
          {:else}
            <p class="meta">{t('clearance.lines.empty')}</p>
          {/each}
        </div>
        {#if !datateam}
          <div class="add">
            <Button variant="outline" onclick={() => (lines = [...lines, newLine('grant', sees.resources[0]?.id)])}><Icon name="plus" />{t('clearance.verb.grant')}</Button>
            <Button variant="outline" onclick={() => (lines = [...lines, newLine('block', sees.resources[0]?.id)])}><Icon name="plus" />{t('clearance.verb.block')}</Button>
            <Button variant="outline" disabled={sees.resources.length === 0} onclick={() => (lines = [...lines, newLine('totals', sees.resources[0]?.id)])}><Icon name="plus" />{t('clearance.verb.totals')}</Button>
            <span class="meta">{t('clearance.add.note')}</span>
          </div>
        {/if}
        {#if owner}
          <Callout icon="info">{t('clearance.owner.notice', { collection: sees.collection.name, ownerUnit: ownerUnitName })}</Callout>
        {:else if datateam}
          <Callout icon="lock-simple">{t('clearance.datateam.notice')}</Callout>
        {/if}
      </section>

      <section id="holders">
        <h3>{t('clearance.holders')}</h3>
        <p class="meta">{t('clearance.holders.lead')}</p>
        <dl class="facts">
          <dt>{t('clearance.for')}</dt>
          <dd>{clearance.forApplications ? t('clearance.for.applications') : t('clearance.for.people')}</dd>
          <dt>{t('clearance.column.heldBy')}</dt>
          <dd>
            <span class="holders">
              {#each holders as holder (holderKey(holder))}
                {@render holderChip(holder, clearance.automatic !== null)}
              {:else}
                <span class="meta">{t('clearance.holders.none')}</span>
              {/each}
              {#if !clearance.automatic && !clearance.forApplications && holderItems.length > 0}
                <LinePick label={t('clearance.holder.add')} items={holderItems}><Icon name="plus" />{t('clearance.holder.add')}</LinePick>
              {/if}
            </span>
          </dd>
        </dl>
        {#if !clearance.automatic && !clearance.forApplications}
          <div class="find">
            <Field label={t('clearance.holder.findUser')}>
              <input {...NO_PASSWORD_MANAGER} type="search" value={personQuery} placeholder={t('clearance.holder.user.placeholder')} oninput={(event) => void search(event.currentTarget.value)} />
            </Field>
            {#if found.length > 0}
              <ul class="found" aria-label={t('clearance.holder.findUser')}>
                {#each found as person (person.id)}
                  <li><button type="button" onclick={() => addPerson(person)}><Icon name="user-fill" />{person.name}<span class="meta">{person.email}</span></button></li>
                {/each}
              </ul>
            {/if}
          </div>
        {:else if !clearance.automatic}
          <form class="find app" onsubmit={addApplication}>
            <Field label={t('clearance.holder.application.name')} hint={t('clearance.holder.application.hint')}>
              <input {...NO_PASSWORD_MANAGER} bind:value={application} maxlength="200" />
            </Field>
            <Button type="submit" variant="outline" disabled={!application.trim()}><Icon name="plus" />{t('clearance.holder.application.add')}</Button>
          </form>
        {/if}
      </section>

      <section id="history">
        <h3>{t('clearance.history')}</h3>
        <p class="meta">{t('clearance.history.lead')}</p>
        {#if loadHistory}<ClearanceHistory load={loadHistory} say={sayHistory} onread={(entries) => knowHolders?.(holdersIn(entries))} oncount={(count) => (historyCount = count)} />{/if}
      </section>

      {#if !clearance.automatic}
        <section id="danger" class="danger">
          <h3>{t('clearance.danger')}</h3>
          <p class="meta">{t('clearance.danger.lead')}</p>
          <p>{t('clearance.delete.text')}</p>
          <Button variant="danger" disabled={busy} onclick={() => (asking = 'delete')}><Icon name="trash-fill" />{t('clearance.delete', { name: clearance.fullName })}</Button>
        </section>
      {/if}
    </div>
  </div>

  {#if asking === 'open'}
    <AlertBox title={t('clearance.open.title', { collection: sees.collection.name, holders: wideNames })} icon="fingerprint-simple" action={t('clearance.open.action', { holders: wideNames })} {busy} onaction={() => void save()} oncancel={() => (asking = undefined)}>
      <p>{t('clearance.open.text')}</p>
      <ul class="opening">
        {#each opening as name (name)}<li><Icon name="fingerprint-simple" />{name}</li>{/each}
      </ul>
      <p>{t('clearance.open.told')}</p>
    </AlertBox>
  {:else if asking === 'delete'}
    <AlertBox title={t('clearance.delete', { name: clearance.fullName })} action={t('clearance.delete.action')} {busy} onaction={() => void remove()} oncancel={() => (asking = undefined)}>
      {t('clearance.delete.confirm')}
    </AlertBox>
  {/if}
{/if}

<style>
  .back { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-small); margin-bottom: 12px; }
  h2 { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 0 0 4px; font-size: var(--text-section); font-weight: var(--weight-medium); }
  h3 { margin: 0 0 4px; font-size: var(--text-body); font-weight: var(--weight-medium); }
  .head { display: flex; align-items: flex-start; gap: 8px; margin-bottom: 14px; }
  .title { flex: 1; min-width: 0; }
  .actions { display: flex; gap: 8px; }
  .prefix-title { color: var(--text-muted); font-weight: var(--weight-regular); }
  .tag { display: inline-flex; align-items: center; gap: 3px; font-size: var(--text-meta); color: var(--text-muted); font-weight: var(--weight-regular); }
  .pencil { all: unset; cursor: pointer; display: inline-flex; color: var(--text-muted); }
  .pencil:focus-visible { outline: 2px solid var(--text-secondary); }
  .new, .edit { max-width: 640px; }
  .edit { flex: 1; }
  .named { display: flex; align-items: center; gap: 4px; }
  .prefix { color: var(--text-muted); font-family: var(--font-mono); font-size: var(--text-meta); }
  .buttons { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
  .foot { display: flex; align-items: center; gap: 8px; margin-top: 14px; }
  .foot p { flex: 1; margin: 0; }
  .templates { display: grid; gap: 8px; }
  .template { display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px; border-radius: var(--radius-md); background: var(--surface-sub); font-size: var(--text-small); cursor: pointer; }
  .template.on { outline: 2px solid var(--text-secondary); }
  .template input { margin: 3px 0 0; accent-color: var(--text-primary); }
  .template b { font-weight: var(--weight-medium); }
  .template select { display: block; margin-top: 8px; }
  .tline { display: block; margin-top: 6px; font-size: var(--text-meta); color: var(--text-secondary); }
  .block { display: block; }
  .gov-edit { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 8px; margin: 0 0 14px; padding: 12px 12px 12px 18px; border-radius: var(--radius-md); background: var(--secondary-tint); }
  .gov-edit p { flex: 1; margin: 0; font-size: var(--text-small); line-height: 1.45; color: color-mix(in srgb, var(--text-on-secondary) 90%, transparent); }
  .gov-edit b { color: var(--text-on-secondary); font-weight: var(--weight-medium); }
  .gov-edit .log { display: flex; align-items: center; gap: 5px; margin-top: 3px; font-size: var(--text-meta); color: color-mix(in srgb, var(--text-on-secondary) 80%, transparent); }
  .gov-edit .quiet { display: inline-flex; align-items: center; gap: 6px; padding: 8px 12px; border: 0; border-radius: var(--radius-pill); background: color-mix(in srgb, var(--text-on-secondary) 16%, transparent);
    color: var(--text-on-secondary); font: var(--weight-medium) var(--text-small) var(--font-family); cursor: pointer; }
  .gov-edit .quiet:hover { background: color-mix(in srgb, var(--text-on-secondary) 26%, transparent); }
  .gov-edit .quiet:focus-visible { outline: 2px solid var(--text-on-secondary); outline-offset: 1px; }
  .layout { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 24px; }
  .parts { display: flex; flex-direction: column; gap: 2px; position: sticky; top: 0; align-self: start; }
  .parts a { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: var(--radius-sm); color: var(--text-primary); text-decoration: none; font-size: var(--text-small); }
  .parts a:hover { background: var(--tint-hover); }
  .count { margin-left: auto; color: var(--text-muted); font-size: var(--text-meta); }
  section { margin-bottom: 26px; }
  .gives { margin: 10px 0 12px; font-size: var(--text-small); }
  .gives b { font-weight: var(--weight-medium); }
  .gives .meta { display: inline; }
  .lines { display: grid; gap: 8px; }
  .add { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 12px 0; }
  .add .meta { margin-left: 6px; }
  .facts { display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: 10px 12px; margin: 10px 0; font-size: var(--text-small); }
  .facts dt { color: var(--text-muted); font-size: var(--text-meta); padding-top: 4px; }
  .facts dd { margin: 0; }
  .holders { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .holder { display: inline-flex; align-items: center; gap: 6px; padding: 3px 4px 3px 10px; border-radius: var(--radius-pill); background: var(--surface-sub); }
  .holder b { font-weight: var(--weight-medium); white-space: nowrap; }
  .holder :global(.icon) { color: var(--text-secondary); }
  .lock { display: inline-flex; margin-right: 6px; color: var(--text-muted); }
  .x { border: 0; background: none; color: var(--text-muted); width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; cursor: pointer; }
  .x:hover { background: var(--tint-active); color: var(--text-primary); }
  .find { max-width: 420px; }
  .find.app { display: flex; align-items: flex-end; gap: 8px; }
  .found { list-style: none; margin: 4px 0 0; padding: 0; }
  .found button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; border-radius: var(--radius-sm); cursor: pointer; font-size: var(--text-small); }
  .found button:hover, .found button:focus-visible { background: var(--tint-hover); }
  .found .meta { margin-left: auto; }
  .opening { list-style: none; padding: 0; margin: 8px 0; }
  .opening li { display: flex; align-items: center; gap: 6px; }
  .problem { display: block; margin: 8px 0; color: var(--signal-urgent); }
  .danger p { margin: 6px 0; }
</style>
