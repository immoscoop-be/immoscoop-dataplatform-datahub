<script lang="ts">
  import type { Note, NoteType } from '@datahub/contracts/notes';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import type { IconName } from '@datahub/ui/foundations/icons.js';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';

  /**
   * The Notes in force of a Resource, in the part of its Overview where its Known Gaps were (DEC-RC-42): a list, one Note
   * per line, its Note Code, its type and its title, and the fields it is about. Read-only for now: the table of the
   * Notes with its filters, and the sheet in which a Note is written and read, are designed before they are built
   * (DEC-RC-42).
   */
  let { notes }: { notes: readonly Note[] } = $props();

  const TYPES: Readonly<Record<NoteType, { text: string; icon: IconName }>> = {
    issue: { text: 'notes.type.issue', icon: 'flag-fill' },
    gap: { text: 'notes.type.gap', icon: 'circle-dashed-fill' },
    observation: { text: 'notes.type.observation', icon: 'info-fill' },
  };
</script>

{#if notes.length > 0}
  <ul class="notes" aria-label={t('notes.listLabel')}>
    {#each notes as note (note.code)}
      <li class="note note-{note.type}">
        <Icon name={TYPES[note.type].icon} />
        <div class="body">
          <p><span class="code">{note.code}</span> · {t(TYPES[note.type].text)}: {note.title}</p>
          {#if note.about.length > 0}<p class="meta">{t('notes.about', { fields: note.about.join(', ') })}</p>{/if}
        </div>
      </li>
    {/each}
  </ul>
{:else}
  <p class="empty">{t('notes.none')}</p>
{/if}

<style>
  .notes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .note { display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px; border-radius: var(--radius-md); background: var(--surface-sub); }
  .note > :global(.icon) { color: var(--text-muted); margin-top: 3px; flex: none; }
  .note-issue > :global(.icon) { color: var(--signal-urgent); }
  .body { flex: 1; min-width: 0; }
  .body p { margin: 0; font-size: var(--text-small); line-height: 1.55; color: var(--text-primary); }
  .body p.meta { margin-top: 2px; font-size: var(--text-meta); color: var(--text-muted); }
  .code { font-family: var(--font-mono); font-size: var(--text-meta); color: var(--text-secondary); }
  .empty { margin: 0; font-size: var(--text-small); color: var(--text-muted); line-height: 1.5; }
</style>
