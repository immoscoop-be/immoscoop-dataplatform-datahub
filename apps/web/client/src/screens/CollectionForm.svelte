<script lang="ts" module>
  /** What saving came to: done, a name already in use, or a failure. */
  export type Saved = 'saved' | 'nameTaken' | 'failed';

  import type { CollectionFields } from '../lib/catalogue.js';
  /** What the form saves: without private or public once Clearance started for the Collection (FR-CO-48). */
  export type FormFields = Omit<CollectionFields, 'visibility'> & Partial<Pick<CollectionFields, 'visibility'>>;

  /**
   * Clearance for the Collection: whether it started, which every User who may change it knows; and where the User may
   * also manage its Clearances (DEC-PL-27), how many it has and the way to Who sees it.
   */
  export interface ClearanceOf {
    started: boolean;
    clearances?: number;
    whoSees?: string;
  }
</script>

<script lang="ts">
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import IconPicker from '@datahub/ui/components/IconPicker.svelte';
  import MarkdownEditor from '@datahub/ui/components/MarkdownEditor.svelte';
  import EditBar from '@datahub/ui/containers/EditBar.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t, tParts } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Field from '@datahub/ui/primitives/Field.svelte';
  import Segmented from '@datahub/ui/primitives/Segmented.svelte';
  import type { Collection } from '../lib/catalogue.js';
  import { GROUPS } from '../lib/routes.js';

  /**
   * The head of the page of a Collection turned into fields, in place, with the edit bar on top
   * (FR-CO-30): its name, description, intro in Markdown (FR-CO-41), Owner Unit, who sees it and its icon. Empty, it makes a new
   * Collection (FR-CO-12). The Owner Unit is one of the Groups whoever edits is in, by name only, with the way to Groups;
   * a User who may make a Collection for any Group chooses from every Group (FR-CO-15, FR-CO-35, `collections.make`,
   * DEC-UX-200). Dissolving is at the bottom, only for an empty Collection (FR-CO-10). Once Clearance started for the
   * Collection, private or public is no field here: a line says its Clearances decide, with the way to Who sees it, and
   * saving sends no visibility (FR-CO-48, DEC-PL-14); before it starts, the field says when it goes (DEC-PL-35).
   */
  let {
    collection,
    groups,
    anyOwnerUnit,
    own = [],
    held = 0,
    onsave,
    oncancel,
    ondissolve,
    clearance,
  }: {
    collection?: Collection;
    /** The Groups to choose the Owner Unit from: undefined while they come, null when they did not. */
    groups: readonly { id: string; name: string }[] | null | undefined;
    /** The Groups are every Group of Data Hub (`collections.make`, any group). */
    anyOwnerUnit: boolean;
    /** The fixed IDs of the groups of the User: a new Collection takes the first of them by default. */
    own?: readonly string[];
    /** How many Resources it holds, withdrawn ones included. */
    held?: number;
    onsave: (fields: FormFields) => Promise<Saved>;
    oncancel: () => void;
    ondissolve?: () => void;
    /** Clearance for it: whether it started, and for whoever may manage its Clearances how many and the way to them; left out where that is not known (FR-CO-48). */
    clearance?: ClearanceOf;
  } = $props();

  // The form starts from the Collection as it is, once; what the User types is theirs after that.
  // svelte-ignore state_referenced_locally
  const start = collection;
  let name = $state(start?.name ?? '');
  let description = $state(start?.description ?? '');
  let intro = $state(start?.intro ?? '');
  let icon: string | null = $state(start?.icon ?? null);
  let visibility: 'private' | 'public' = $state(start?.visibility ?? 'private');
  let ownerUnit = $state(start?.ownerUnit.id ?? '');
  let saving = $state(false);
  let tried = $state(false);
  let taken: string | undefined = $state();
  let failed = $state(false);

  /** The Groups to choose from, by name, with the current Owner Unit in them even when the User is not in it. */
  const options = $derived.by(() => {
    const list = groups ?? [];
    return start && !list.some((group) => group.id === start.ownerUnit.id) ? [{ id: start.ownerUnit.id, name: start.ownerUnit.name }, ...list] : list;
  });
  /** What stands under the Owner Unit: which Groups it lists, with the way to Groups, or why there are none. */
  const ownerHint = $derived(
    groups === null
      ? undefined
      : tParts(groups && options.length === 0 ? 'collection.field.owner.none' : anyOwnerUnit ? 'collection.field.owner.hintDataTeam' : 'collection.field.owner.hint', {}, { groups: 'Groups' }),
  );
  // A new Collection takes a group of the User until they choose another, also from every group of the domain.
  $effect(() => {
    if (!ownerUnit && options[0]) {
      ownerUnit = (options.find((group) => own.includes(group.id)) ?? options[0]).id;
    }
  });
  const owner = $derived(options.find((group) => group.id === ownerUnit)?.name ?? '');

  const problems = $derived({
    name: name.trim().length < 1 || name.trim().length > 80 ? t('collection.problem.name') : taken === name.trim() ? t('collection.problem.nameTaken', { name: taken }) : undefined,
    description: description.trim().length < 1 || description.trim().length > 500 ? t('collection.problem.description') : undefined,
    icon: icon ? undefined : t('collection.problem.icon'),
    owner: ownerUnit ? undefined : t('collection.problem.owner'),
  });

  const ownerProblem = $derived(tried && groups && options.length > 0 ? problems.owner : undefined);

  async function save(event: SubmitEvent) {
    event.preventDefault();
    tried = true;
    failed = false;
    if (Object.values(problems).some(Boolean) || !icon) {
      return;
    }
    saving = true;
    const fields: FormFields = { name: name.trim(), description: description.trim(), icon, ownerUnit, intro: intro.trim() };
    const outcome = await onsave(clearance?.started ? fields : { ...fields, visibility });
    saving = false;
    if (outcome === 'nameTaken') {
      taken = name.trim();
    }
    failed = outcome === 'failed';
  }
</script>

<form class="card form" onsubmit={save} novalidate>
  <EditBar
    text={t(start ? 'collection.editing' : 'collection.making')}
    cancelLabel={t('collection.cancel')}
    saveLabel={t('collection.save')}
    {saving}
    {oncancel}
  />
  {#if failed}<p class="failed" role="alert">{t('collection.problem.failed')}</p>{/if}
  <div class="tiles">
    <div class="sub">
      <Field label={t('collection.field.name')} problem={tried || taken ? problems.name : undefined}>
        <input {...NO_PASSWORD_MANAGER} bind:value={name} maxlength="80" />
      </Field>
      <Field label={t('collection.field.description')} problem={tried ? problems.description : undefined}>
        <textarea {...NO_PASSWORD_MANAGER} bind:value={description} rows="3" maxlength="500"></textarea>
      </Field>
      <!-- The intro, in Markdown, shown on the page of the Collection (DEC-UX-158). -->
      <Field label={t('collection.field.intro')} group>
        <MarkdownEditor id="intro" bind:value={intro} label={t('collection.field.intro')} note={t('collection.field.intro.note')} maxlength={10000} />
      </Field>
      <Field label={t('collection.field.owner')} hint={groups === null ? t('collection.field.owner.failed') : undefined} problem={ownerProblem}>
        <select bind:value={ownerUnit} disabled={!groups || options.length === 0}>
          {#each options as group (group.id)}
            <option value={group.id}>{group.name}</option>
          {/each}
        </select>
        <!-- The Groups are kept in Data Hub, on Groups, where the hint leads (collection-edit). -->
        {#if ownerHint && !ownerProblem}
          <span class="explain">{#each ownerHint as part, index (index)}{#if 'name' in part}<a class="text-link" href={GROUPS}>{part.name}</a>{:else}{part.text}{/if}{/each}</span>
        {/if}
      </Field>
      {#if clearance?.started && start}
        <!-- Its Clearances decide who sees it: no field, a line with the way to Who sees it for whoever may change them,
             without it for whoever may not (FR-CO-48, DEC-UX-452). -->
        <Field label={t('collection.field.visibility')} group>
          <p class="who"><Icon name="shield-check" /><span
              >{clearance.clearances === undefined
                ? t('collection.whoSees.lineOthers', { collection: start.name })
                : t('collection.whoSees.line', { count: clearance.clearances, collection: start.name })}</span
            ></p>
          {#if clearance.whoSees}<a class="text-link who-link" href={clearance.whoSees}>{t('clearance.title', { collection: start.name })}<Icon name="arrow-right" /></a>{/if}
        </Field>
      {:else}
      <Field label={t('collection.field.visibility')} group>
        <Segmented
          options={[
            { value: 'private', label: t('collections.private'), icon: 'lock-simple-fill' },
            { value: 'public', label: t('collections.public'), icon: 'globe-simple-fill' },
          ]}
          bind:value={visibility}
          label={t('collection.field.visibility')}
        />
        <span class="explain">{visibility === 'public' ? t('collection.visibility.public') : t('collection.visibility.private', { owner })}</span>
        {#if clearance && start}<span class="explain">{t('collection.whoSees.untilStart', { collection: start.name })}</span>{/if}
      </Field>
      {/if}
    </div>
    <div class="sub">
      <Field label={t('icon.label')} group problem={tried ? problems.icon : undefined}>
        <IconPicker bind:value={icon} />
      </Field>
    </div>
  </div>
  {#if start && ondissolve}
    <div class="dissolve">
      <span class="trash"><Icon name="trash-fill" /></span>
      <p>
        <b>{t('collection.dissolve.title')}</b>
        {held > 0 ? t('collection.dissolve.full', { count: held }) : t('collection.dissolve.empty')}
      </p>
      <Button variant="quiet" disabled={held > 0} onclick={ondissolve}>{t('collection.dissolve')}</Button>
    </div>
  {/if}
</form>

<style>
  .form { margin-top: 10px; border-radius: var(--radius-xl); padding: 16px 18px 18px; }
  .tiles { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 10px; }
  .sub { border-radius: var(--radius-md); padding: 16px 18px; background: var(--surface-sub); min-width: 0; }
  .explain { display: block; margin-top: 6px; font-size: var(--text-meta); color: var(--text-muted); line-height: 1.5; }
  .text-link { color: inherit; text-decoration: underline; text-underline-offset: 3px; }
  .who { display: flex; gap: 8px; align-items: flex-start; margin: 2px 0 6px; font-size: var(--text-small); color: var(--text-secondary); line-height: 1.5; }
  .who :global(.icon) { flex: none; margin-top: 2px; font-size: 17px; }
  .who-link { display: inline-flex; align-items: center; gap: 4px; font-size: var(--text-small); color: var(--text-secondary); }
  .failed { margin: 0 0 10px; font-size: var(--text-small); color: var(--signal-urgent); }
  .dissolve { display: flex; align-items: center; gap: 12px; margin-top: 12px; padding: 12px 16px; border-radius: var(--radius-callout); background: var(--surface-sub); }
  .trash { display: inline-flex; font-size: 22px; color: var(--text-secondary); }
  .dissolve p { flex: 1; margin: 0; font-size: var(--text-small); line-height: 1.5; }
  b { font-weight: var(--weight-medium); }
</style>
