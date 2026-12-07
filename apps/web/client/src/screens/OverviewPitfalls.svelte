<script lang="ts">
  import MarkdownText from '@datahub/ui/components/MarkdownText.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import IconButton from '@datahub/ui/primitives/IconButton.svelte';
  import PitfallForm from './PitfallForm.svelte';

  /**
   * The pitfalls of a Resource in Known Behaviour (FR-RC-23, DEC-RC-43, DEC-UX-384): one text in Markdown again, as the
   * intended use, as the items of before were moved into one text each. Its Owner Unit and the Data Team write it in one
   * form, from the line at the bottom or the pencil on it; what is known about specific rows or fields is a Note. Required
   * to publish: the pitfalls, or "Nothing to add", kept with who said it (DEC-MR-16).
   */
  let {
    pitfalls,
    canEdit,
    onsave,
    adding = $bindable(false),
    said = null,
    onnothing,
  }: {
    /** Its pitfalls, one text in Markdown; empty while none are written. */
    pitfalls: string;
    canEdit: boolean;
    /** Saves the text; answers whether it worked. */
    onsave: (text: string) => Promise<boolean>;
    /** The pitfalls being written; the quick window and the Flow Box open it too (DEC-UX-258). */
    adding?: boolean;
    /** Who said there are none, and when (DEC-MR-16). */
    said?: { by: string; at: string } | null;
    /** Says there is nothing to add, while it is not published; answers whether it worked. */
    onnothing?: () => Promise<boolean>;
  } = $props();

  let busy = $state(false);
  let failed = $state(false);

  const LOCALES = { nl: 'nl-BE', en: 'en-GB' } as const;
  const day = (at: string) => new Intl.DateTimeFormat(LOCALES[currentLanguage()], { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(at));
  const written = $derived(pitfalls.trim() !== '');

  async function attempt(work: () => Promise<boolean>): Promise<boolean> {
    busy = true;
    failed = false;
    const done = await work();
    busy = false;
    failed = !done;
    return done;
  }

  async function save(text: string) {
    if (text === pitfalls || (await attempt(() => onsave(text)))) adding = false;
  }
</script>

{#if adding && canEdit}
  <div class="adding"><PitfallForm id="pitfalls" text={pitfalls} {busy} label={t(written ? 'pitfalls.change' : 'pitfalls.new')} saveLabel={t('collection.save')} onsave={save} oncancel={() => (adding = false)} /></div>
{:else if written}
  <div class="pitfall">
    <Icon name="warning-fill" />
    <div class="body"><div class="text"><MarkdownText source={pitfalls} /></div></div>
    {#if canEdit}
      <span class="tools"><IconButton icon="pencil-simple-line" label={t('pitfalls.change')} onclick={() => (adding = true)} /></span>
    {/if}
  </div>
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
  {#if !adding && !written}
    <button type="button" class="add" onclick={() => (adding = true)}><Icon name="plus" /><span>{t('pitfalls.placeholder')}</span><span class="add-word">{t('gaps.add')}</span></button>
  {/if}
  {#if failed}<p class="failed" role="alert">{t('pitfalls.failed')}</p>{/if}
  <p class="help">{t('pitfalls.help')}</p>
{/if}

<style>
  .pitfall { display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px; border-radius: var(--radius-md); background: var(--surface-solid); }
  .pitfall > :global(.icon) { color: var(--signal-warn); margin-top: 3px; flex: none; }
  .body { flex: 1; min-width: 0; }
  .text { margin: 0; }
  .text :global(.md) { color: var(--text-primary); max-width: none; }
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
