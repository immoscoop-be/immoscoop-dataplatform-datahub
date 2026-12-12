<script lang="ts">
  import MenuButton, { type MenuChoice } from '@datahub/ui/containers/MenuButton.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import { type ClassificationView, type FieldLabel, isPersonal, labelOf, suggested, suggestionWhy } from '../../lib/clearance.js';
  import { lockWord } from '../../lib/hiddenFields.js';

  /**
   * The Classification of a field (Classification menu, DEC-UX-442): `common`, `personal-data`, the others of the
   * Collection, New Classification…, or Not Offered. Before its Resource is confirmed, it shows what Data Hub suggests,
   * with why; a field the Resource stands on is never Not Offered, and says why with its lock (DEC-RC-47).
   */
  let {
    field,
    classifications,
    busy = false,
    onpick,
    onnew,
  }: {
    field: FieldLabel;
    classifications: readonly ClassificationView[];
    busy?: boolean;
    /** Gives it a Classification, or makes it Not Offered with null. */
    onpick: (classification: string | null) => void;
    /** New Classification…: makes one, to give it after. */
    onnew?: () => void;
  } = $props();

  const label = $derived(labelOf(field));
  const personal = $derived(isPersonal(label, classifications));
  const why = $derived(field.suggestion && suggested(field) ? suggestionWhy(field.suggestion) : null);
  const choices: MenuChoice[] = $derived([
    ...classifications.map((one) => ({
      key: `c:${one.name}`,
      icon: one.personal ? ('fingerprint-simple' as const) : ('tag' as const),
      label: one.name,
      hint: one.name === label ? (suggested(field) ? t('clearance.label.suggested') : t('clearance.label.current')) : one.personal ? t('clearance.label.personal') : t('clearance.label.notPersonal'),
      run: () => onpick(one.name),
    })),
    ...(onnew ? [{ key: 'new', icon: 'plus' as const, label: t('clearance.label.new'), run: onnew }] : []),
    ...(field.locked.length === 0 ? [{ key: 'none', icon: 'eye-closed' as const, label: 'Not Offered', hint: label === null ? t('clearance.label.current') : t('clearance.label.ownerOnly'), run: () => onpick(null) }] : []),
  ]);
</script>

<span class="pick" class:busy aria-busy={busy}>
  <MenuButton
    variant="outline"
    icon={label === null ? 'eye-closed' : personal ? 'fingerprint-simple' : 'tag'}
    text={label ?? 'Not Offered'}
    label={t('clearance.label.of', { field: field.field })}
    caption={t('clearance.label.of', { field: field.field })}
    align="start"
    {choices}
  />
  {#if suggested(field)}<span class="suggested" title={t('clearance.label.suggestedTitle')}><Icon name="sparkle" />{t('clearance.label.suggestedMark')}</span>{/if}
  {#if field.locked.length > 0}<span class="lock" title={t('clearance.label.locked')}><Icon name="lock-simple" />{lockWord(field.locked[0]!)}</span>{/if}
  {#if why}<span class="meta why">{why}</span>{/if}
</span>

<style>
  .pick { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
  .pick.busy { opacity: .6; pointer-events: none; }
  .suggested, .lock { display: inline-flex; align-items: center; gap: 3px; font-size: var(--text-meta); color: var(--text-muted); white-space: nowrap; }
  .why { flex-basis: 100%; }
</style>
