<script lang="ts">
  import MarkdownText from '@datahub/ui/components/MarkdownText.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import IconButton from '@datahub/ui/primitives/IconButton.svelte';
  import type { Pitfall } from '../lib/catalogue.js';
  import IssueChip from './IssueChip.svelte';
  import PitfallForm from './PitfallForm.svelte';
  import RecordedMeta from './RecordedMeta.svelte';

  /**
   * The pitfalls of a Resource in Known Behaviour (FR-RC-36, DEC-RC-36, DEC-UX-384): a list, one item each as Known
   * Gaps are, each its text in Markdown, who added it and when, and, recorded from the EDA, a link to its EDA-Probe on
   * that same line; an issue carries the chip Issue before its text. Its Owner Unit and the Data Team add one from the
   * line at the bottom and change or remove one on its own line; an issue is not removed by hand, as it ends once its
   * EDA-Probe is read as Expected after a new run (DEC-ED-40). Required to publish: some pitfalls, or "Nothing to
   * add", kept with who said it (DEC-MR-16).
   */
  let {
    resource,
    pitfalls,
    canEdit,
    onadd,
    onchange,
    onremove,
    adding = $bindable(false),
    said = null,
    onnothing,
  }: {
    /** The Resource, for the link to the EDA. */
    resource: string;
    pitfalls: readonly Pitfall[];
    canEdit: boolean;
    /** Each answers whether it worked. */
    onadd: (text: string) => Promise<boolean>;
    onchange: (pitfall: Pitfall, text: string) => Promise<boolean>;
    onremove: (pitfall: Pitfall) => Promise<boolean>;
    /** A new pitfall being written; the quick window and the Flow Box open it too (DEC-UX-258). */
    adding?: boolean;
    /** Who said there are none, and when (DEC-MR-16). */
    said?: { by: string; at: string } | null;
    /** Says there is nothing to add, while it is not published; answers whether it worked. */
    onnothing?: () => Promise<boolean>;
  } = $props();

  let changing: string | undefined = $state();
  let busy = $state(false);
  let failed = $state(false);

  const LOCALES = { nl: 'nl-BE', en: 'en-GB' } as const;
  const day = (at: string) => new Intl.DateTimeFormat(LOCALES[currentLanguage()], { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(at));

  async function attempt(work: () => Promise<boolean>): Promise<boolean> {
    busy = true;
    failed = false;
    const done = await work();
    busy = false;
    failed = !done;
    return done;
  }

  async function add(text: string) {
    if (await attempt(() => onadd(text))) adding = false;
  }

  async function save(pitfall: Pitfall, text: string) {
    if (text === pitfall.text || (await attempt(() => onchange(pitfall, text)))) changing = undefined;
  }
</script>

{#if pitfalls.length > 0}
  <ul class="pitfalls">
    {#each pitfalls as pitfall (pitfall.id)}
      <li class="pitfall" class:open={changing === pitfall.id}>
        {#if changing === pitfall.id}
          <div class="body">
            <PitfallForm text={pitfall.text} {busy} label={t('pitfalls.change')} saveLabel={t('collection.save')} onsave={(text) => save(pitfall, text)} oncancel={() => (changing = undefined)} />
          </div>
        {:else}
          <Icon name="warning-fill" />
          <div class="body">
            <div class="text">{#if pitfall.issue}<IssueChip />{/if}<MarkdownText source={pitfall.text} /></div>
            <RecordedMeta {resource} addedBy={pitfall.addedBy} addedAt={pitfall.addedAt} eda={pitfall.eda} />
          </div>
          {#if canEdit}
            <span class="tools">
              <IconButton
                icon="pencil-simple-line"
                label={t('pitfalls.change')}
                onclick={() => {
                  adding = false;
                  changing = pitfall.id;
                }}
              />
              {#if !pitfall.issue}<IconButton icon="trash" label={t('pitfalls.remove')} disabled={busy} onclick={() => attempt(() => onremove(pitfall))} />{/if}
            </span>
          {/if}
        {/if}
      </li>
    {/each}
  </ul>
{:else if said}
  <p class="empty">{t('overview.nothing.said', { by: said.by, date: day(said.at) })}</p>
{:else}
  <p class="empty">{t('resource.nothingYet')}</p>
  <!-- Required to publish: the pitfalls, or "Nothing to add", kept with who and when (DEC-MR-16). -->
  {#if canEdit && onnothing}
    <p class="why">{t('overview.nothing.pitfalls')}</p>
    <Button variant="outline" onclick={() => attempt(onnothing)}><Icon name="check" />{t('overview.nothing')}</Button>
  {/if}
{/if}

{#if canEdit}
  {#if adding}
    <div class="adding"><PitfallForm id="pitfalls" {busy} label={t('pitfalls.new')} saveLabel={t('gaps.add')} onsave={add} oncancel={() => (adding = false)} /></div>
  {:else}
    <button
      type="button"
      class="add"
      onclick={() => {
        changing = undefined;
        adding = true;
      }}><Icon name="plus" /><span>{t('pitfalls.placeholder')}</span><span class="add-word">{t('gaps.add')}</span></button
    >
  {/if}
  {#if failed}<p class="failed" role="alert">{t('pitfalls.failed')}</p>{/if}
  <p class="help">{t('pitfalls.help')}</p>
{/if}

<style>
  .pitfalls { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .pitfall { display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px; border-radius: var(--radius-md); background: var(--surface-solid); }
  .pitfall.open { padding: 0; background: none; }
  .pitfall > :global(.icon) { color: var(--signal-warn); margin-top: 3px; flex: none; }
  .body { flex: 1; min-width: 0; }
  .text { margin: 0 0 4px; }
  .text :global(.md) { color: var(--text-primary); max-width: none; }
  /* The chip stands before the first line of the text. */
  .text :global(.md > :first-child) { display: inline; }
  .tools { display: flex; gap: 2px; flex: none; opacity: 0; }
  .pitfall:hover .tools, .pitfall:focus-within .tools { opacity: 1; }
  .adding { margin-top: 6px; }
  .add { all: unset; box-sizing: border-box; width: 100%; display: flex; align-items: center; gap: 10px; margin-top: 6px; padding: 10px 14px; border-radius: var(--radius-md); outline: 1px dashed var(--tint-active); font-size: var(--text-small); color: var(--text-muted); cursor: text; }
  .add > :global(.icon) { flex: none; }
  .add > span:first-of-type { flex: 1; min-width: 0; }
  .add-word { color: var(--text-secondary); font-weight: var(--weight-medium); }
  .add:hover { outline-color: var(--text-muted); }
  .add:focus-visible { outline: 2px solid var(--text-secondary); }
  .empty { margin: 0; font-size: var(--text-small); color: var(--text-muted); line-height: 1.5; }
  .why { margin: 8px 0; font-size: var(--text-meta); color: var(--text-muted); line-height: 1.5; }
  .help { margin: 8px 0 0; font-size: var(--text-meta); color: var(--text-muted); line-height: 1.5; }
  .failed { margin: 8px 0 0; font-size: var(--text-small); color: var(--signal-urgent); }
</style>
