<script lang="ts">
  import { t } from '@datahub/ui/foundations/texts.svelte.js';

  /**
   * The chip Issue before the text of a Known Gap or a pitfall recorded as A problem (DEC-UX-384), its only mark: it
   * stays until its EDA-Probe runs again and its result is read as Expected (DEC-ED-40).
   */
</script>

<span class="issue" title={t('recorded.issue.title')}>{t('recorded.issue')}</span>

<style>
  .issue { display: inline-flex; align-items: center; margin-right: 6px; padding: 0 8px; border-radius: var(--radius-pill); font-size: var(--text-meta); font-weight: var(--weight-medium); line-height: 1.6;
    color: var(--surface-solid); background: var(--signal-urgent); vertical-align: 1px; }
</style>
