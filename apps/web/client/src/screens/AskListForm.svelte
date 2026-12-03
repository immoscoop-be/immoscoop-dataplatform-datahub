<script lang="ts">
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import Sentence from '@datahub/ui/foundations/Sentence.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';

  /**
   * Ask the Data Team, for a field on Relationships hold that no Resource the User may see lists (DEC-ED-60): the Messages
   * of the Resource open on this form, in place of a new Message, as "Seems wrong?" opens them on its own (FR-CV-17). It
   * says what the EDA needs, from the field and its mapping, never naming a Resource the User may not see; its words are
   * filled in by Data Hub and editable. Sent, it is a Request to the Data Team, the Owner told (MSG-RES-12).
   */
  let {
    field,
    identity,
    entity = identity.split('.')[0] ?? identity,
    subject,
    owner,
    onsend,
    oncancel,
  }: {
    /** The field Relationships hold matches against a list. */
    field: string;
    /** What it is mapped to, as `entity.identifier`, such as `office.officeId`. */
    identity: string;
    /** How the row names the Entity whose list is asked for; its name in the Domain Model to start with. */
    entity?: string;
    /** The Display Name of the Resource the Request is on. */
    subject: string;
    /** The name of its Owner Unit, which is told too; null when it has none. */
    owner: string | null;
    /** Sends it: `sent` once sent, or given back as the one open; `listed` with the Resource that lists it already. */
    onsend: (text: string) => Promise<'sent' | 'failed' | { listed: string }>;
    oncancel: () => void;
  } = $props();

  // Filled in by Data Hub from the field and its mapping; the User changes it as they like.
  let text = $state((() => t('askList.text', { subject, entity, field, identity }))());
  let busy = $state(false);
  let failed = $state(false);
  let listed = $state<string | null>(null);

  async function send(): Promise<void> {
    if (!text.trim() || busy) return;
    busy = true;
    const outcome = await onsend(text.trim()).catch(() => 'failed' as const);
    failed = outcome === 'failed';
    listed = typeof outcome === 'object' ? outcome.listed : null;
    busy = false;
  }
</script>

<section class="ask" aria-label={t('askList.title', { entity })}>
  <div class="top">
    <span class="label">{t('askList.title', { entity })}</span>
    <span class="kind">Request</span>
  </div>
  <div class="need">
    <b>{t('askList.need')}</b>
    <p><Sentence key="askList.need.text" values={{ entity }} names={{ field, identity }} /></p>
  </div>
  <label class="field">
    <span>{t('askList.words')}</span>
    <textarea {...NO_PASSWORD_MANAGER}
      data-autofocus
      rows="4"
      maxlength="4000"
      bind:value={text}
      onkeydown={(event) => {
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void send();
        if (event.key === 'Escape') oncancel();
      }}
    ></textarea>
  </label>
  <div class="foot">
    <p class="meta" role={failed || listed ? 'alert' : undefined}>
      {#if listed}<Sentence key="askList.listed" values={{ list: listed, entity }} names={{ field }} />
      {:else if failed}{t('askList.failed')}
      {:else}<Icon name="bell-simple-fill" />{owner ? t('askList.notify', { owner, subject }) : t('askList.notify.team')}{/if}
    </p>
    <Button variant="quiet" onclick={oncancel}>{t('collection.cancel')}</Button>
    <Button disabled={busy || !text.trim() || listed !== null} onclick={send}><Icon name="paper-plane-tilt-fill" />{t('askList.send')}</Button>
  </div>
  <p class="after"><Sentence key="askList.after" values={{ subject, entity }} names={{ field }} /></p>
</section>

<style>
  .ask { border-radius: var(--radius-lg); padding: 14px 16px; background: var(--surface-sub); }
  .top { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
  .label { flex: 1; font-size: var(--text-meta); font-weight: var(--weight-medium); color: var(--text-secondary); }
  .kind { flex: none; font-size: 10px; font-weight: var(--weight-medium); padding: 2px 8px; border-radius: var(--radius-pill); color: var(--text-primary); background: var(--tint-active); }
  .need { margin: 0 0 12px; padding: 10px 12px; border-radius: var(--radius-md); background: var(--surface-solid); font-size: var(--text-small); line-height: 1.5; color: var(--text-secondary); }
  .need b { color: var(--text-primary); font-weight: var(--weight-medium); }
  .need p { margin: 0; }
  .need :global(.mono) { font-family: var(--font-mono, ui-monospace, monospace); font-size: 12px; color: var(--text-primary); }
  .field { display: block; margin-top: 10px; }
  .field > span { display: block; margin-bottom: 6px; font-size: var(--text-meta); font-weight: var(--weight-medium); color: var(--text-secondary); }
  textarea { width: 100%; min-height: 64px; box-sizing: border-box; font: var(--text-small) var(--font-family); line-height: 1.5; color: var(--text-primary); background: var(--surface-solid);
    border: 1px solid var(--tint-active); border-radius: var(--radius-field); padding: 8px 10px; resize: vertical; }
  textarea:focus { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .foot { display: flex; align-items: center; gap: 12px; margin-top: 10px; }
  .meta { flex: 1; margin: 0; display: flex; align-items: center; gap: 5px; line-height: 1.4; font-size: var(--text-meta); color: var(--text-muted); }
  .meta :global(.icon) { flex: none; }
  .after { margin: 14px 2px 0; font-size: var(--text-meta); line-height: 1.5; color: var(--text-muted); }
</style>
