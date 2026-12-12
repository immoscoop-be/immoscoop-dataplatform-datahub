<script lang="ts" module>
  /** A Group the User is in, to pick. */
  export interface GroupToPick {
    id: string;
    name: string;
    memberCount: number;
  }
</script>

<script lang="ts">
  import type { Form, GrantForm } from '@datahub/contracts/clearance';
  import Sheet from '@datahub/ui/containers/Sheet.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t, tParts } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import { initialsOfMember } from '../lib/groups.js';
  import { initialsOf } from '../lib/initials.js';
  import type { Lowering, Problem, RunnableBy, Shortfall } from '../lib/query.js';
  import LinePick, { type PickItem } from './clearance/LinePick.svelte';

  /**
   * Runnable by (FR-SR-84, DEC-UX-446): a slide-in from the quick window. The User picks a Group they are in, and Data
   * Hub works out from the Clearances of each member now who can run the query as it stands, who cannot and what each
   * of them gets of the field that stops them, never the Clearance behind it (DEC-SR-53). When lowering one field lets
   * them all run, it offers that in one click, with the sentence that the User too then gets it in that form. It runs
   * nothing, and shows nobody's rows.
   */
  let {
    groups,
    load,
    lower,
    said,
    form,
    onclose,
  }: {
    /** The Groups the User is in. */
    groups: () => Promise<GroupToPick[]>;
    load: (group: string) => Promise<{ kind: 'runnable'; runnable: RunnableBy } | { kind: 'refused'; problems: Problem[] }>;
    /** Lowers a field of a line, as the line itself does; absent for a query the User does not write. */
    lower?: (lowering: Lowering) => Promise<boolean>;
    /** A problem in the words of the query page. */
    said: (problem: Problem) => string;
    /** A form in words: masked, hashed. */
    form: (form: Form) => string;
    onclose: () => void;
  } = $props();

  let picks = $state<GroupToPick[] | null | 'failed'>(null);
  let picked = $state<GroupToPick | null>(null);
  let shown = $state<{ kind: 'runnable'; runnable: RunnableBy } | { kind: 'refused'; problems: Problem[] } | { kind: 'failed' } | null>(null);
  /** The field lowered here, so that the verdict says with which form every member runs it. */
  let lowered = $state<Lowering | null>(null);
  let lowering = $state(false);
  let foldOpen = $state(false);
  /** Each pick asks again; an answer for a Group picked before is dropped. */
  let asked = 0;

  $effect(() => {
    let current = true;
    groups().then(
      (found) => {
        if (!current) return;
        picks = found;
        if (found[0]) void pick(found[0]);
      },
      (error: unknown) => {
        console.error('The Groups of the User could not be read', error);
        if (current) picks = 'failed';
      },
    );
    return () => {
      current = false;
    };
  });

  async function pick(group: GroupToPick, keepLowered = false): Promise<void> {
    picked = group;
    if (!keepLowered) lowered = null;
    foldOpen = false;
    shown = null;
    const mine = ++asked;
    try {
      const found = await load(group.id);
      if (mine === asked) shown = found;
    } catch (error) {
      console.error('Who can run the query could not be worked out', error);
      if (mine === asked) shown = { kind: 'failed' };
    }
  }

  async function lowerIt(to: Lowering): Promise<void> {
    if (!lower || !picked) return;
    lowering = true;
    try {
      if (await lower(to)) {
        lowered = to;
        await pick(picked, true);
      }
    } finally {
      lowering = false;
    }
  }

  const items = $derived<PickItem[]>(
    Array.isArray(picks) ? picks.map((group) => ({ key: group.id, label: group.name, icon: 'users-three', hint: t('query.runnable.members', { count: group.memberCount }), on: group.id === picked?.id, run: () => void pick(group) })) : [],
  );

  const initials = (name: string): string => (name.includes('@') ? initialsOfMember(null, name) : initialsOf(name));

  /** What stops one member, in words: the field and the form they get, never the Clearance (DEC-SR-53). */
  function short(shortfall: Shortfall): { key: string; field: string | null; values: Record<string, string> } {
    if (shortfall.reason === 'notVisible') return { key: 'query.runnable.notVisible', field: null, values: { name: shortfall.resource.displayName } };
    if (shortfall.reason === 'totals') return { key: 'query.runnable.totals', field: null, values: { name: shortfall.resource.displayName } };
    const gets = shortfall.gets ?? 'none';
    const key = gets === 'none' ? 'query.runnable.notGot' : gets === 'totals' ? 'query.runnable.onlyTotals' : 'query.runnable.atMost';
    return { key, field: shortfall.field, values: { form: form(gets) } };
  }

  /** The lowering as drawn: one field of one line, offered only for a query the User writes. */
  const fix = $derived(shown?.kind === 'runnable' && lower && shown.runnable.lowering?.length === 1 ? shown.runnable.lowering[0] : undefined);
  const FORM_ICONS: Partial<Record<GrantForm, 'asterisk' | 'hash' | 'eye'>> = { view: 'eye', masked: 'asterisk', hashed: 'hash' };
</script>

<Sheet title={t('query.runnable.title')} {onclose}>
  {#snippet top()}<p class="top meta">{t('query.runnable.top')}</p>{/snippet}
  {#snippet lead()}<span class="lead"><Icon name="users-three" /></span>{/snippet}
  <p class="intro meta">{t('query.runnable.intro')}</p>
  {#if picks === null}
    <Loading />
  {:else if picks === 'failed'}
    <p class="said" role="alert">{t('query.runnable.failed')}</p>
  {:else if picks.length === 0}
    <p class="meta empty">{t('query.runnable.noGroup')}</p>
  {:else}
    <div class="chooser">
      <span class="meta">{t('query.runnable.group')}</span>
      <LinePick label={t('query.runnable.group')} {items}>
        <Icon name="users-three" />{picked?.name ?? ''}<span class="meta">{t('query.runnable.members', { count: shown?.kind === 'runnable' ? shown.runnable.members : (picked?.memberCount ?? 0) })}</span>
      </LinePick>
    </div>
    <div class="list">
      {#if shown === null}
        <Loading />
      {:else if shown.kind === 'failed'}
        <p class="said" role="alert">{t('query.runnable.failed')}</p>
      {:else if shown.kind === 'refused'}
        <div class="said" role="alert">
          <p><Icon name="warning-fill" />{t('query.runnable.refused')}</p>
          <ul>
            {#each shown.problems as problem, index (index)}<li>{said(problem)}</li>{/each}
          </ul>
        </div>
      {:else}
        {@const runnable = shown.runnable}
        {@const all = runnable.cannot.length === 0}
        <div class="verdict" class:ok={all}>
          <Icon name={all ? 'check-circle-fill' : 'users-three-fill'} />
          <div>
            <b>{t('query.runnable.verdict', { can: runnable.can.length, members: runnable.members })}</b>
            <span class="meta">
              {#if !all}
                {t('query.runnable.short', { count: runnable.cannot.length })}
              {:else if lowered}
                {#each tParts('query.runnable.allLowered', { form: form(lowered.form), group: runnable.group.name }, { field: lowered.field }) as piece, index (index)}{#if 'name' in piece}<span class="mono">{piece.name}</span>{:else}{piece.text}{/if}{/each}
              {:else}
                {t('query.runnable.all', { group: runnable.group.name })}
              {/if}
            </span>
          </div>
        </div>
        <div class="bar" role="presentation"><span style:width={`${runnable.members === 0 ? 100 : Math.round((runnable.can.length / runnable.members) * 100)}%`}></span></div>
        {#if !all}
          <p class="panel-label">{t('query.runnable.cannot')} <span class="count">{runnable.cannot.length}</span></p>
          {#each runnable.cannot as person, index (index)}
            <div class="person">
              <span class="av" aria-hidden="true">{initials(person.name)}</span>
              <span class="name" title={person.name}>{person.name}</span>
              <span class="meta">
                {#each person.shortfalls as shortfall, at (at)}
                  {@const words = short(shortfall)}
                  {#if at > 0}{', '}{/if}{#each tParts(words.key, words.values, words.field === null ? {} : { field: words.field }) as piece, part (part)}{#if 'name' in piece}<span class="mono">{piece.name}</span>{:else}{piece.text}{/if}{/each}
                {/each}
              </span>
            </div>
          {/each}
          {#if fix}
            <div class="fix">
              <Icon name="arrow-down-right" />
              <p>{#each tParts('query.runnable.fix', { form: form(fix.form), name: fix.resource.displayName, count: runnable.members }, { field: fix.field }) as piece, index (index)}{#if 'name' in piece}<span class="mono">{piece.name}</span>{:else}{piece.text}{/if}{/each}</p>
              <Button variant="outline" disabled={lowering} onclick={() => void lowerIt(fix)}><Icon name={FORM_ICONS[fix.form] ?? 'asterisk'} />{t('query.lower', { form: form(fix.form) })}</Button>
            </div>
          {/if}
        {/if}
        {#if runnable.can.length > 0}
          <button class="fold" type="button" aria-expanded={foldOpen} onclick={() => (foldOpen = !foldOpen)}><Icon name={foldOpen ? 'caret-down' : 'caret-right'} />{t('query.runnable.can', { count: runnable.can.length })}</button>
          {#if foldOpen}
            {#each runnable.can as name, index (index)}
              <div class="person can">
                <span class="av" aria-hidden="true">{initials(name)}</span>
                <span class="name wide" title={name}>{name}</span>
              </div>
            {/each}
          {/if}
        {/if}
      {/if}
    </div>
  {/if}
  {#snippet foot()}<p class="meta">{t('query.runnable.foot')}</p>{/snippet}
</Sheet>

<style>
  .top { margin: 0 0 2px; }
  .lead { display: inline-flex; font-size: 22px; color: var(--text-secondary); margin-top: 2px; }
  .intro { display: block; margin: 0; line-height: 1.5; }
  .empty { display: block; margin: 16px 0 0; }
  .chooser { display: flex; align-items: center; gap: 10px; margin-top: 16px; }
  .chooser :global(.meta) { margin-left: 4px; }
  .chooser > .meta { margin-left: 0; }
  .list { margin: 12px -6px 0; }
  .verdict { display: flex; gap: 12px; align-items: flex-start; margin: 6px 6px 0; padding: 12px 14px; border-radius: var(--radius-md); background: var(--surface-sub); }
  .verdict > :global(.icon) { font-size: 22px; color: var(--text-secondary); flex: none; }
  .verdict b { display: block; font-weight: var(--weight-medium); }
  .verdict .meta { display: block; margin-top: 2px; line-height: 1.5; }
  .bar { height: 6px; margin: 10px 6px 0; border-radius: var(--radius-mark); background: var(--tint-active); overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--text-primary); border-radius: var(--radius-mark); }
  .panel-label { margin: 16px 6px 6px; }
  .person { display: grid; grid-template-columns: 30px minmax(70px, 28%) minmax(0, 1fr); align-items: center; gap: 8px; padding: 8px 6px; border-bottom: 1px solid var(--tint-hover); }
  .person.can { grid-template-columns: 30px minmax(0, 1fr); }
  .av { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 50%; background: var(--tint-active); color: var(--text-secondary); font-size: 9px; font-weight: var(--weight-medium); }
  .name { font-size: var(--text-small); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .person .meta { line-height: 1.4; }
  .fix { display: flex; align-items: center; gap: 10px; margin: 12px 6px 0; padding: 10px 12px; border-radius: var(--radius-md); background: var(--surface-sub); }
  .fix p { flex: 1; margin: 0; font-size: var(--text-small); line-height: 1.5; }
  .fix > :global(.icon) { color: var(--text-secondary); flex: none; }
  .fix :global(button) { flex: none; }
  .fold { all: unset; display: flex; align-items: center; gap: 6px; margin: 14px 6px 6px; font-size: var(--text-small); color: var(--text-secondary); cursor: pointer; }
  .fold:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 2px; }
  .mono { font-family: var(--font-mono); font-size: var(--text-meta); }
  .said { padding: 12px 14px; border-radius: var(--radius-md); background: color-mix(in srgb, var(--signal-urgent) 10%, var(--surface-solid)); font-size: var(--text-small); line-height: 1.5; }
  .said p { display: flex; align-items: center; gap: 6px; margin: 0; font-weight: var(--weight-medium); }
  .said :global(.icon) { color: var(--signal-urgent); }
  .said ul { margin: 6px 0 0; padding-left: 20px; }
</style>
