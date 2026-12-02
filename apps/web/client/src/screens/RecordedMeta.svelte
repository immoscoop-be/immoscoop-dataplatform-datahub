<script lang="ts">
  import type { EdaLink } from '@datahub/contracts/eda';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { PROBE_TEXTS } from '../lib/eda.js';
  import { probePath } from '../lib/routes.js';

  /**
   * The line under a Known Gap or a pitfall (DEC-UX-384): who added it and when, and, for one recorded from a result of
   * the EDA, "From the EDA:" with the EDA-Probe and the field, a link to it, on that same line.
   */
  let { resource, addedBy, addedAt, eda = null }: { resource: string; addedBy: string | null; addedAt: string | null; eda?: EdaLink | null } = $props();

  const LOCALES = { nl: 'nl-BE', en: 'en-GB' } as const;
  const day = (at: string) => new Intl.DateTimeFormat(LOCALES[currentLanguage()], { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(at));
  const added = $derived(addedBy && addedAt ? t('gaps.addedBy', { name: addedBy, date: day(addedAt) }) : '');
</script>

{#if added || eda}
  <span class="meta"
    >{added}{#if eda}{added ? ' · ' : ''}{t('recorded.fromEda')}{' '}<a href={probePath(resource, eda.probe)}>{t(PROBE_TEXTS[eda.probe])}{eda.field ? ` · ${eda.field}` : ''}</a>{/if}</span
  >
{/if}

<style>
  .meta { font-size: var(--text-meta); color: var(--text-muted); }
  .meta a { color: var(--text-secondary); text-underline-offset: 3px; }
</style>
