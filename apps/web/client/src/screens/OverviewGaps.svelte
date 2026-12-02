<script lang="ts">
  import type { GapScope } from '@datahub/contracts/gaps';
  import { hasScope } from '@datahub/contracts/gaps';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import IconButton from '@datahub/ui/primitives/IconButton.svelte';
  import type { Field, KnownGap } from '../lib/catalogue.js';
  import type { GapProposal } from '../lib/gaps.js';
  import GapForm from './GapForm.svelte';
  import GapScopeView from './GapScope.svelte';
  import IssueChip from './IssueChip.svelte';
  import RecordedMeta from './RecordedMeta.svelte';

  /**
   * The Known Gaps of a Resource, a part of its Overview (FR-RC-21, DEC-UX-170): a list, one gap per line, each with
   * who added it and when, and where it holds as chips: a period, fields and rows (FR-RC-24, DEC-UX-177). Its Owner
   * Unit and the Data Team add a gap from the line at the bottom, which opens a form, and change or remove one on its
   * own line, without editing the others; every change goes into its Log. The why is plain text. A gap proposed
   * elsewhere, such as by Dig into (FR-ED-20), opens in the form of a new gap, filled in, for the User to save or not.
   * The Known Gaps are advised, not required to publish: without one, a Resource has none known, and there is no
   * "Nothing to add" (DEC-MR-22, DEC-UX-333). One recorded from a result of the EDA links to its EDA-Probe on the line
   * of who added it; an issue carries the chip Issue and is not removed by hand (DEC-UX-384, DEC-ED-40).
   */
  let {
    resource,
    gaps,
    fields,
    dateField = null,
    canEdit,
    onadd,
    onchange,
    onremove,
    adding = $bindable(false),
    proposal = $bindable(null),
  }: {
    /** The Resource, for the link to the EDA. */
    resource: string;
    gaps: readonly KnownGap[];
    /** The fields of the Resource, to narrow a gap down by. */
    fields: readonly Field[];
    /** The Date Field of the Resource, which a period follows unless it names another (FR-RC-34). */
    dateField?: string | null;
    canEdit: boolean;
    /** Each answers whether it worked. */
    onadd: (text: string, scope: GapScope | null) => Promise<boolean>;
    onchange: (gap: KnownGap, text: string, scope: GapScope | null) => Promise<boolean>;
    onremove: (gap: KnownGap) => Promise<boolean>;
    /** A new gap being written; the quick window opens it too (DEC-UX-258). */
    adding?: boolean;
    /** The why and the scope the new gap is filled in with, as proposed elsewhere; gone once it is saved or cancelled. */
    proposal?: GapProposal | null;
  } = $props();

  let changing: string | undefined = $state();
  let busy = $state(false);
  let failed = $state(false);

  const known = $derived(new Set(fields.map((field) => field.name)));

  async function attempt(work: () => Promise<boolean>): Promise<boolean> {
    busy = true;
    failed = false;
    const done = await work();
    busy = false;
    failed = !done;
    return done;
  }

  async function add(text: string, scope: GapScope | null) {
    if (await attempt(() => onadd(text, scope))) stopAdding();
  }

  function stopAdding() {
    adding = false;
    proposal = null;
  }

  async function save(gap: KnownGap, text: string, scope: GapScope | null) {
    const same = text === gap.text && JSON.stringify(scope) === JSON.stringify(hasScope(gap.scope) ? gap.scope : null);
    if (same || (await attempt(() => onchange(gap, text, scope)))) changing = undefined;
  }
</script>

{#if gaps.length > 0}
  <p class="label">{t('gaps.listLabel')}</p>
  <ul class="gaps">
    {#each gaps as gap (gap.id)}
      <li class="gap" class:open={changing === gap.id}>
        {#if changing === gap.id}
          <div class="body">
            <GapForm
              text={gap.text}
              scope={gap.scope}
              {fields}
              {dateField}
              {busy}
              label={t('gaps.change')}
              saveLabel={t('collection.save')}
              onsave={(text, scope) => save(gap, text, scope)}
              oncancel={() => (changing = undefined)}
            />
          </div>
        {:else}
          <Icon name="circle-dashed-fill" />
          <div class="body">
            <p>{#if gap.issue}<IssueChip />{/if}{gap.text}</p>
            {#if hasScope(gap.scope)}<GapScopeView scope={gap.scope} {known} />{/if}
            <RecordedMeta {resource} addedBy={gap.addedBy} addedAt={gap.addedAt} eda={gap.eda} />
          </div>
          {#if canEdit}
            <span class="tools">
              <IconButton
                icon="pencil-simple-line"
                label={t('gaps.change')}
                onclick={() => {
                  stopAdding();
                  changing = gap.id;
                }}
              />
              {#if !gap.issue}<IconButton icon="trash" label={t('gaps.remove')} disabled={busy} onclick={() => attempt(() => onremove(gap))} />{/if}
            </span>
          {/if}
        {/if}
      </li>
    {/each}
  </ul>
{:else}
  <p class="empty">{t('gaps.none')}</p>
{/if}

{#if canEdit}
  {#if adding}
    <div class="adding">
      <GapForm text={proposal?.text} scope={proposal?.scope ?? null} {fields} {dateField} {busy} label={t('gaps.new')} saveLabel={t('gaps.add')} onsave={add} oncancel={stopAdding} />
    </div>
  {:else}
    <button
      type="button"
      class="add"
      onclick={() => {
        changing = undefined;
        adding = true;
      }}><Icon name="plus" /><span>{t('gaps.placeholder')}</span><span class="add-word">{t('gaps.add')}</span></button
    >
  {/if}
  {#if failed}<p class="failed" role="alert">{t('gaps.failed')}</p>{/if}
  <p class="help">{t('gaps.help')}</p>
{/if}

<style>
  .label { margin: 0 0 8px; font-size: var(--text-meta); color: var(--text-muted); }
  .gaps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .gap { display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px; border-radius: var(--radius-md); background: var(--surface-sub); }
  .gap.open { padding: 0; background: none; }
  .gap > :global(.icon) { color: var(--text-muted); margin-top: 3px; flex: none; }
  .body { flex: 1; min-width: 0; }
  .body p { margin: 0 0 4px; font-size: var(--text-small); line-height: 1.55; color: var(--text-primary); white-space: pre-line; }
  .tools { display: flex; gap: 2px; flex: none; opacity: 0; }
  .gap:hover .tools, .gap:focus-within .tools { opacity: 1; }
  .adding { margin-top: 6px; }
  .add { all: unset; box-sizing: border-box; width: 100%; display: flex; align-items: center; gap: 10px; margin-top: 6px; padding: 10px 14px; border-radius: var(--radius-md); outline: 1px dashed var(--tint-active); font-size: var(--text-small); color: var(--text-muted); cursor: text; }
  .add > :global(.icon) { flex: none; }
  .add > span:first-of-type { flex: 1; min-width: 0; }
  .add-word { color: var(--text-secondary); font-weight: var(--weight-medium); }
  .add:hover { outline-color: var(--text-muted); }
  .add:focus-visible { outline: 2px solid var(--text-secondary); }
  .empty { margin: 0; font-size: var(--text-small); color: var(--text-muted); line-height: 1.5; }
  .help { margin: 8px 0 0; font-size: var(--text-meta); color: var(--text-muted); line-height: 1.5; }
  .failed { margin: 8px 0 0; font-size: var(--text-small); color: var(--signal-urgent); }
</style>
