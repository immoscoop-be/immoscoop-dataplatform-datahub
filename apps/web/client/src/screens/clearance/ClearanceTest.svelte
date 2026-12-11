<script lang="ts">
  import Callout from '@datahub/ui/containers/Callout.svelte';
  import Table from '@datahub/ui/containers/Table.svelte';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import Field from '@datahub/ui/primitives/Field.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import Segmented from '@datahub/ui/primitives/Segmented.svelte';
  import { NotFound } from '../../lib/api.js';
  import type { Catalogue } from '../../lib/catalogue.js';
  import { type ClearanceState, formWord, groupedForms, type TestColumn, testColumns, type TestForm, type TestResult, type Unsaved } from '../../lib/clearance.js';
  import { clearancePath } from '../../lib/routes.js';
  import { type HolderInfo, holderName } from './holders.js';

  /**
   * The tab Test of Who sees a Collection (FR-PL-29, DEC-PL-29): what someone sees of it from all their Clearances
   * together, as catalogue works it out for a query. From a Resource, the Test grid: its fields against every holder,
   * each cell the form it comes in and the Clearance that decided it; a holder zooms in on it. From a User picked by
   * name, whose Groups catalogue asks identity (DEC-PL-35), a Group or an application, per Resource what it gets and
   * through which Clearance. With a change not saved yet, it shows what saving would change, marked, with the way back
   * to it.
   */
  let {
    sees,
    catalogue,
    names,
    ownerUnitName,
    findPeople,
    start,
    unsaved,
    go,
  }: {
    sees: ClearanceState;
    catalogue: Pick<Catalogue, 'testClearance'>;
    names: Readonly<Record<string, HolderInfo>>;
    /** Colleagues by what is typed, from two characters on, to test one of them (DEC-PL-35). */
    findPeople: (q: string) => Promise<{ id?: string; name: string; email: string }[]>;
    ownerUnitName: string;
    /** The Resource it starts from. */
    start?: string;
    unsaved?: Unsaved;
    go: (path: string) => void;
  } = $props();

  type From = 'resource' | 'user' | 'group' | 'application';
  let from: From = $state('resource');
  let resourceId: string = $state('');
  let holderKey: string = $state('');
  /** What each holder sees, by the key of its column; with a change not saved yet, also what they see now. */
  let results: Record<string, TestResult> | undefined = $state();
  let before: Record<string, TestResult> | undefined = $state();
  let failed = $state(false);

  /** The holders, with the change not saved yet in place, so that a holder it adds has its column. */
  const columns = $derived(
    testColumns({
      collection: sees.collection,
      clearances: sees.clearances.map((clearance) => (unsaved && clearance.id === unsaved.id && unsaved.holders ? { ...clearance, holders: unsaved.holders } : clearance)),
    }),
  );
  // One User, picked by name (DEC-PL-35).
  let personQuery = $state('');
  let found: { id: string; name: string; email: string }[] = $state([]);
  let searching = 0;
  let person: { id: string; name: string } | undefined = $state();
  let personResult: TestResult | undefined = $state();
  let personProblem: 'failed' | 'unknown' | undefined = $state();

  async function search(q: string): Promise<void> {
    personQuery = q;
    const at = ++searching;
    if (q.trim().length < 2) {
      found = [];
      return;
    }
    try {
      const people = await findPeople(q.trim());
      if (at === searching) found = people.flatMap((one) => (one.id ? [{ id: one.id, name: one.name, email: one.email }] : []));
    } catch {
      if (at === searching) found = [];
    }
  }

  function pick(chosen: { id: string; name: string }): void {
    person = chosen;
    personQuery = '';
    found = [];
  }

  async function runPerson(chosen: { id: string; name: string }, change: Unsaved | undefined): Promise<void> {
    personResult = undefined;
    personProblem = undefined;
    const changed = change ? { id: change.id, ...(change.holders ? { holders: change.holders } : {}), ...(change.lines ? { lines: change.lines } : {}) } : undefined;
    try {
      const result = await catalogue.testClearance(sees.collection.id, { user: chosen.id }, changed);
      if (person?.id === chosen.id) personResult = result;
    } catch (error) {
      if (person?.id === chosen.id) personProblem = error instanceof NotFound ? 'unknown' : 'failed';
    }
  }

  $effect(() => {
    if (person) void runPerson(person, unsaved);
  });

  /** The name of a Group the User reaches the Collection through. */
  const groupName = (group: string) => holderName({ group }, names);

  const shownResource = $derived(sees.resources.find((one) => one.id === resourceId) ?? sees.resources[0]);
  const shownColumn = $derived(columns.find((column) => column.key === holderKey));

  $effect(() => {
    resourceId = start ?? sees.resources[0]?.id ?? '';
  });

  async function run(list: readonly TestColumn[], change: Unsaved | undefined): Promise<void> {
    results = undefined;
    before = undefined;
    failed = false;
    const changed = change ? { id: change.id, ...(change.holders ? { holders: change.holders } : {}), ...(change.lines ? { lines: change.lines } : {}) } : undefined;
    try {
      const [now, was] = await Promise.all([
        Promise.all(list.map(async (column) => [column.key, await catalogue.testClearance(sees.collection.id, column.runner, changed)] as const)),
        changed ? Promise.all(list.map(async (column) => [column.key, await catalogue.testClearance(sees.collection.id, column.runner)] as const)) : Promise.resolve(undefined),
      ]);
      results = Object.fromEntries(now);
      before = was ? Object.fromEntries(was) : undefined;
    } catch {
      failed = true;
    }
  }

  $effect(() => {
    void run(columns, unsaved);
  });

  function columnName(column: TestColumn): string {
    if (column.kind === 'datateam') return 'Data Team';
    if (column.kind === 'owner') return ownerUnitName || holderName({ group: column.id }, names);
    if (column.kind === 'allUsers') return 'All Users';
    if (column.kind === 'group') return holderName({ group: column.id }, names);
    if (column.kind === 'user') return holderName({ user: column.id }, names);
    return column.id;
  }

  function columnMeta(column: TestColumn): string {
    if (column.kind === 'datateam') return '.datateam';
    if (column.kind === 'owner') return 'Owner Unit';
    if (column.kind === 'allUsers') return t('clearance.test.anyone');
    if (column.kind === 'group') return 'Group';
    if (column.kind === 'user') return 'User';
    return t('clearance.holder.application');
  }

  function zoom(column: TestColumn): void {
    holderKey = column.key;
    from = column.kind === 'application' ? 'application' : 'group';
  }

  const cellOf = (source: Record<string, TestResult> | undefined, column: string, resource: string, field: string) =>
    source?.[column]?.resources.find((one) => one.id === resource)?.fields.find((one) => one.field === field);
  const changedCell = (column: string, resource: string, field: string) => {
    if (!before) return false;
    const now = cellOf(results, column, resource, field);
    const was = cellOf(before, column, resource, field);
    return now?.form !== was?.form || now?.by !== was?.by;
  };
  const shortForm = (form: TestForm) => (form === 'none' ? '–' : formWord(form));
  const pickable = $derived(columns.filter((column) => (from === 'application' ? column.kind === 'application' : column.kind !== 'application')));

  $effect(() => {
    if (from !== 'resource' && !pickable.some((column) => column.key === holderKey)) holderKey = pickable[0]?.key ?? '';
  });
</script>

<p class="meta intro">{t('clearance.test.intro')}</p>

{#if unsaved}
  <Callout icon="flask">
    {t('clearance.test.unsaved', { clearance: unsaved.fullName })}
    {#snippet action()}<a class="back" href={clearancePath(sees.collection.id, unsaved.id)}>{t('clearance.test.back')}</a>{/snippet}
  </Callout>
{/if}

<div class="tools">
  <Segmented
    options={[
      { value: 'resource', label: 'Resource' },
      { value: 'user', label: 'User' },
      { value: 'group', label: 'Group' },
      { value: 'application', label: t('clearance.test.application') },
    ]}
    value={from}
    onchange={(value) => (from = value)}
    label={t('clearance.test.from')}
  />
  {#if from === 'resource'}
    <select bind:value={resourceId} aria-label="Resource">
      {#each sees.resources as one (one.id)}<option value={one.id}>{one.displayName}</option>{/each}
    </select>
  {:else if from === 'user'}
    <div class="find">
      <Field label={t('clearance.holder.findUser')}>
        <input {...NO_PASSWORD_MANAGER} type="search" value={personQuery} placeholder={t('clearance.holder.user.placeholder')} oninput={(event) => void search(event.currentTarget.value)} />
      </Field>
      {#if found.length > 0}
        <ul class="found" aria-label={t('clearance.holder.findUser')}>
          {#each found as one (one.id)}
            <li><button type="button" onclick={() => pick(one)}><Icon name="user-fill" />{one.name}<span class="meta">{one.email}</span></button></li>
          {/each}
        </ul>
      {/if}
    </div>
  {:else if pickable.length > 0}
    <select bind:value={holderKey} aria-label={from === 'application' ? t('clearance.test.application') : 'Group'}>
      {#each pickable as column (column.key)}<option value={column.key}>{columnName(column)} · {columnMeta(column)}</option>{/each}
    </select>
  {/if}
</div>

{#if from === 'user'}
  {#if !person}
    <p class="meta">{t('clearance.test.user.pick', { collection: sees.collection.name })}</p>
  {:else if personProblem === 'unknown'}
    <p class="meta problem" role="alert">{t('clearance.test.user.unknown', { name: person.name })}</p>
  {:else if personProblem}
    <p class="meta problem" role="alert">{t('clearance.test.failed')}</p>
  {:else if !personResult}
    <Loading />
  {:else}
    {@const through = (personResult.through ?? []).map(groupName)}
    {@const held = personResult.held ?? []}
    <div class="who person">
      <Icon name="user-fill" />
      <p>
        <b>{personResult.user?.name ?? person.name}</b>
        <span class="meta block">
          {#if personResult.user && !personResult.user.active}{t('clearance.test.user.inactive')}
          {:else}{through.length > 0 ? t('clearance.test.user.in', { groups: through.join(', ') }) : t('clearance.test.user.notIn')}{/if}
          {held.length > 0 ? t('clearance.test.user.holds', { clearances: held.join(', ') }) : t('clearance.test.user.holdsNone')}
        </span>
      </p>
    </div>
    {@render sight(personResult)}
  {/if}
{:else if failed}
  <p class="meta problem" role="alert">{t('clearance.test.failed')}</p>
{:else if !results}
  <Loading />
{:else if from === 'resource'}
  {#if shownResource}
    <p class="meta">{t('clearance.test.grid', { resource: shownResource.displayName })}</p>
    <div class="grid">
      <Table label={t('clearance.test.grid', { resource: shownResource.displayName })}>
        {#snippet head()}
          <tr>
            <th>{t('clearance.test.field')}</th>
            {#each columns as column (column.key)}
              <th>
                <button type="button" class="zoom" title={t('clearance.test.zoom', { holder: columnName(column) })} onclick={() => zoom(column)}>
                  {columnName(column)}<span class="meta block">{columnMeta(column)}</span>
                </button>
              </th>
            {/each}
          </tr>
        {/snippet}
        {#each shownResource.fields as field (field.field)}
          <tr>
            <td><span class="field">{field.field}</span><span class="meta block">{field.classification ?? t('clearance.test.notOffered')}</span></td>
            {#each columns as column (column.key)}
              {@const cell = cellOf(results, column.key, shownResource.id, field.field)}
              <td class="cell form-{cell?.form ?? 'none'}" class:changed={changedCell(column.key, shownResource.id, field.field)} title={cell?.by ? t('clearance.test.by', { clearance: cell.by }) : t('clearance.test.noLine')}>
                {shortForm(cell?.form ?? 'none')}
                {#if changedCell(column.key, shownResource.id, field.field)}<span class="meta block mark">{t('clearance.test.changed')}</span>{/if}
              </td>
            {/each}
          </tr>
        {/each}
      </Table>
    </div>
    {#if !shownResource.published}<p class="meta note">{t('clearance.test.notPublished')}</p>{/if}
  {/if}
{:else if shownColumn}
  <p class="meta who"><b>{columnName(shownColumn)}</b> · {columnMeta(shownColumn)}</p>
  {@render sight(results[shownColumn.key])}
{/if}

<!-- Per Resource what a holder or a User gets, and through which Clearance. -->
{#snippet sight(result: TestResult | undefined)}
  {#each result?.resources ?? [] as one (one.id)}
    {@const published = sees.resources.find((resource) => resource.id === one.id)?.published ?? false}
    <section class="resource">
      <h3><Icon name="table" />{one.displayName}{#if !published}<span class="meta"> · {t('clearance.test.notPublishedShort')}</span>{/if}</h3>
      <Table label={one.displayName}>
        {#snippet head()}
          <tr><th>{t('clearance.test.fields')}</th><th>{t('clearance.test.gets')}</th><th>{t('clearance.test.decidedBy')}</th></tr>
        {/snippet}
        {#each groupedForms(one.fields) as group, index (index)}
          <tr>
            <td><span class="field">{group.fields.join(' · ')}</span></td>
            <td class="form-{group.form}">{shortForm(group.form)}</td>
            <td class="muted">{group.by ?? t('clearance.test.noLine')}</td>
          </tr>
        {/each}
      </Table>
      {#each one.totals as total, index (index)}<p class="meta">{t('clearance.test.totals', { k: total.k, clearance: total.by })}</p>{/each}
    </section>
  {/each}
{/snippet}

<style>
  .intro { margin: 0 0 12px; }
  .back { white-space: nowrap; }
  .tools { display: flex; align-items: center; gap: 10px; margin: 14px 0; flex-wrap: wrap; }
  select { font: inherit; font-size: var(--text-small); padding: 6px 10px; border-radius: var(--radius-md); border: 1px solid var(--tint-hover); background: var(--card); color: var(--text-primary); }
  .problem { display: block; margin: 12px 0; }
  .grid { margin-top: 8px; }
  .zoom { all: unset; cursor: pointer; display: block; color: var(--text-primary); font-weight: var(--weight-medium); }
  .zoom:hover { text-decoration: underline; }
  .zoom:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 2px; }
  .field { font-family: var(--font-mono); font-size: var(--text-meta); }
  .cell { white-space: nowrap; }
  .form-none, .muted { color: var(--text-muted); }
  .form-masked, .form-hashed, .form-totals, .form-rows { color: var(--text-secondary); }
  .changed { box-shadow: inset 3px 0 0 var(--secondary-tint); }
  .mark { color: var(--secondary-tint); }
  .block { display: block; }
  .note { margin-top: 10px; }
  .who { margin: 4px 0 10px; }
  .person { display: flex; align-items: flex-start; gap: 10px; font-size: var(--text-small); }
  .person p { margin: 0; }
  .person b { font-weight: var(--weight-medium); }
  .find { min-width: 280px; max-width: 420px; }
  .found { list-style: none; margin: 4px 0 0; padding: 0; }
  .found button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; border-radius: var(--radius-sm); cursor: pointer; font-size: var(--text-small); }
  .found button:hover, .found button:focus-visible { background: var(--tint-hover); }
  .found .meta { margin-left: auto; }
  .resource { margin-top: 18px; }
  .resource h3 { display: flex; align-items: center; gap: 6px; margin: 0 0 6px; font-size: var(--text-body); font-weight: var(--weight-medium); }
</style>
