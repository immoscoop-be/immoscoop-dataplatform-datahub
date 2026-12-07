<script lang="ts">
  import type { RelationshipKind } from '@datahub/contracts/eda';
  import Sentence from '@datahub/ui/foundations/Sentence.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import { KIND_TEXTS } from '../lib/edaRelations.js';

  /**
   * The first line of a card of Relationships hold, above its flow and not a title (DEC-UX-407): the kind of
   * relationship, known from what is recorded (DEC-ED-62), in words, with its relation type beside it, quieter. Without
   * a list, as on a field that has none, the line names the Entity it points at instead.
   */
  let {
    kind,
    relationType,
    resource,
    list,
    entity,
  }: {
    kind: RelationshipKind;
    relationType: string | null;
    /** The Display Name of the Resource of the EDA. */
    resource: string;
    /** The Display Name of the list it is matched against; null when it has none. */
    list: string | null;
    /** The Entity it points at, for a field without a list. */
    entity: string;
  } = $props();
</script>

<p class="kind">
  <b>{t(KIND_TEXTS[kind].name)}</b>{': '}{#if list !== null}{t(KIND_TEXTS[kind].line, { resource, list })}{:else}<Sentence key={KIND_TEXTS[kind].entity} values={{ resource }} names={{ entity }} />{/if}
  {#if relationType}<span class="type" title={t('eda.rel.kind.type')}>{relationType}</span>{/if}
</p>

<style>
  .kind { margin: 0; padding: 12px 16px 0; font-size: var(--text-small); line-height: 1.45; color: var(--text-secondary); }
  .kind b { font-weight: var(--weight-medium); color: var(--text-primary); }
  .type { margin-left: 10px; font-family: var(--font-mono); font-size: 11.5px; color: var(--text-muted); }
</style>
