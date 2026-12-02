<script lang="ts">
  import Sheet from '@datahub/ui/containers/Sheet.svelte';
  import { formatBytes } from '@datahub/ui/foundations/bytes.js';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { ago, day } from '@datahub/ui/foundations/when.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import CopyButton from '@datahub/ui/primitives/CopyButton.svelte';
  import Field from '@datahub/ui/primitives/Field.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import type { ExcelKey, Identity } from '../lib/identity.js';
  import { myPagePath } from '../lib/routes.js';

  /**
   * "Open in Excel" on the page of a Lens (DEC-UX-380, DEC-UX-381, DEC-CH-07): everything Excel needs, on the Lens itself.
   * What Excel gets, in one sentence; the User's Excel keys for this Lens, one for each workbook, with Stop, which asks in
   * its place; and "New Excel key", which asks for which workbook, then shows the three things Excel asks for, numbered,
   * each with Copy: the key's own address, the user name and the key, shown once, with the steps in Excel through OData,
   * on Windows and on a Mac. A Lens that reads above 100 MB with its defaults says Excel cannot get it.
   */
  let {
    lens,
    email,
    identity,
    feedOf,
    lifetimeDays = 365,
    large,
    canMake = true,
    onclose,
  }: {
    lens: { id: string; name: string };
    /** The user name Excel asks: the e-mail of the User. */
    email: string;
    identity: Pick<Identity, 'excelKeys' | 'makeExcelKey' | 'revokeExcelKey'>;
    /** The address of the feed of a key, by the reference of its address. */
    feedOf: (ref: string) => string;
    /** How long a key lasts, as the Permission group of the User says (`excel.keys`). */
    lifetimeDays?: number;
    /** What it reads with its defaults, above what a run may read without approval: Excel cannot get it (OP-CH-04). */
    large?: { reads: number; limit: number } | undefined;
    /** The User may make Excel keys (`excel.keys`). */
    canMake?: boolean;
    onclose: () => void;
  } = $props();

  const MONTH = 30 * 24 * 60 * 60 * 1000;
  let keys: ExcelKey[] | null | undefined = $state();
  /** The keys stopped while the sheet is open: they stay, struck through, until it closes. */
  let stopped: ExcelKey[] = $state([]);
  let mode: 'list' | 'new' | 'made' = $state('list');
  let workbook = $state('');
  let problem = $state('');
  let busy = $state(false);
  let made: { key: ExcelKey; secret: string } | undefined = $state();
  let stopping: string | undefined = $state();

  async function load() {
    try {
      keys = (await identity.excelKeys()).filter((key) => key.lens?.id === lens.id && !key.revokedAt && new Date(key.expiresAt).getTime() > Date.now());
    } catch (error) {
      console.error('The Excel keys could not be read', error);
      keys = null;
    }
  }
  $effect(() => {
    load();
  });

  const until = $derived(day(new Date(Date.now() + lifetimeDays * 24 * 60 * 60 * 1000).toISOString(), currentLanguage()));
  const soon = (key: ExcelKey) => new Date(key.expiresAt).getTime() - Date.now() < MONTH;

  function start() {
    [mode, workbook, problem, made] = ['new', '', '', undefined];
  }

  async function make(event: SubmitEvent) {
    event.preventDefault();
    const wanted = workbook.trim();
    if (wanted.length < 1 || wanted.length > 80) {
      problem = t('excel.workbook.problem');
      return;
    }
    busy = true;
    try {
      made = await identity.makeExcelKey(wanted, lens);
      mode = 'made';
      await load();
    } catch (error) {
      console.error('The Excel key could not be made', error);
      problem = t('excel.failed');
    }
    busy = false;
  }

  async function stop(key: ExcelKey) {
    busy = true;
    try {
      await identity.revokeExcelKey(key.id);
      stopping = undefined;
      stopped = [...stopped, { ...key, revokedAt: new Date().toISOString() }];
      await load();
    } catch (error) {
      console.error(`The Excel key ${key.name} could not be stopped`, error);
      problem = t('excel.stopFailed');
    }
    busy = false;
  }

  // A key stopped here shows once, struck through, also before the list is read again.
  const listed = $derived([...(keys ?? []).filter((key) => !stopped.some((one) => one.id === key.id)), ...stopped]);
</script>

<Sheet title={t('excel.title')} {onclose}>
  {#snippet head()}<span class="meta">{lens.name}</span>{/snippet}
  <p class="meta intro">{t('excel.intro')}</p>

  {#if large}
    <!-- Too large for Excel: above what a run may read without someone approving it, which Excel cannot ask (OP-CH-04). -->
    <div class="large" role="status">
      <span class="sign"><Icon name="warning-fill" /></span>
      <p>
        <b>{t('excel.large.title')}</b>
        {t('excel.large.text', { size: formatBytes(large.reads, currentLanguage()), limit: formatBytes(large.limit, currentLanguage()) })}
      </p>
    </div>
  {:else}
    {#if mode === 'made' && made}
      <!-- Its own address, the user name and the key, each to copy; the key shown once (DEC-CH-07). -->
      <div class="made">
        <p class="made-head"><span class="sign"><Icon name="check-circle-fill" /></span><span><b>{t('excel.made', { name: made.key.name })}</b> {t('excel.made.copy')}</span></p>
        {#each [{ label: 'excel.address', value: feedOf(made.key.ref ?? ''), copy: 'excel.copy.address' }, { label: 'excel.user', value: email, copy: 'excel.copy.user' }, { label: 'excel.password', value: made.secret, copy: 'excel.copy.key' }] as thing, i (thing.label)}
          <div class="copy">
            <span class="n" aria-hidden="true">{i + 1}</span>
            <div class="what">
              <span class="label">{t(thing.label)}</span>
              <div class="box"><span class="mono value">{thing.value}</span><CopyButton text={thing.value} label={t(thing.copy)} /></div>
            </div>
          </div>
        {/each}
        <p class="warn"><span class="sign"><Icon name="eye-slash-fill" /></span><span><b>{t('excel.once.title')}</b> {t('excel.once.text')}</span></p>
        <span class="label steps-label">{t('excel.inExcel')}</span>
        <ol class="steps">
          <li>{t('excel.step.feed')}</li>
          <li>{t('excel.step.basic')}</li>
          <li>{t('excel.step.load')}</li>
        </ol>
      </div>
    {:else if mode === 'new'}
      <form id="new-excel-key" class="new" onsubmit={make} novalidate>
        <Field label={t('excel.workbook')} problem={problem || undefined}>
          <!-- svelte-ignore a11y_autofocus -->
          <input {...NO_PASSWORD_MANAGER} bind:value={workbook} maxlength="80" placeholder={t('excel.workbook.placeholder')} autofocus />
        </Field>
        <p class="meta hint">{t('excel.workbook.hint', { day: until })}</p>
      </form>
    {/if}

    <div class="yours">
      <h3>{t('excel.yours')}</h3>
      {#if keys}<span class="meta">{keys.length}</span>{/if}
    </div>
    {#if keys === null}
      <p class="meta">{t('keys.failed')}</p>
    {:else if keys === undefined}
      <Loading />
    {:else if listed.length === 0}
      <p class="meta">{t('excel.none')}</p>
    {:else}
      <ul class="keys" aria-label={t('excel.yours')}>
        {#each listed as key (key.id)}
          {#if stopping === key.id}
            <li class="key confirm">
              <span class="sign"><Icon name="warning-fill" /></span>
              <span class="grow"><b>{t('keys.stop.title', { name: key.name })}</b> {t('keys.stop.text')}</span>
              <Button variant="outline" onclick={() => (stopping = undefined)}>{t('excel.cancel')}</Button>
              <Button variant="danger" disabled={busy} onclick={() => stop(key)}>{t('keys.stop')}</Button>
            </li>
          {:else}
            <li class="key" class:stopped={key.revokedAt !== null}>
              <Icon name="key" />
              <span class="name">
                <span class="title">{key.name}</span>
                <span class="meta">
                  {#if key.revokedAt}
                    {t('excel.key.stopped', { day: day(key.revokedAt, currentLanguage()) })}
                  {:else}
                    {t('excel.key.made', { day: day(key.createdAt, currentLanguage()) })} · {key.lastUsedAt ? t('excel.key.used', { when: ago(key.lastUsedAt, currentLanguage()) }) : t('excel.key.notUsed')} ·
                    <span class:soon={soon(key)}>{t('excel.key.ends', { day: day(key.expiresAt, currentLanguage()) })}</span>
                  {/if}
                </span>
              </span>
              {#if !key.revokedAt}<Button variant="outline" label={`${t('keys.stop')} ${key.name}`} onclick={() => (stopping = key.id)}>{t('keys.stop')}</Button>{/if}
            </li>
          {/if}
        {/each}
      </ul>
    {/if}
    {#if problem && mode !== 'new'}<p class="meta problem" role="alert">{problem}</p>{/if}
    <p class="meta all">{t('excel.allKeys')} <a href={myPagePath('keys')}>{t('excel.allKeys.link')}</a></p>
  {/if}

  {#snippet foot()}
    {#if mode === 'new'}
      <Button variant="outline" onclick={() => (mode = 'list')}>{t('excel.cancel')}</Button>
      <Button type="submit" form="new-excel-key" disabled={busy}><Icon name="key-fill" />{t('excel.make')}</Button>
    {:else if mode === 'made'}
      <Button onclick={() => (mode = 'list')}>{t('excel.done')}</Button>
    {:else}
      <Button variant="outline" onclick={onclose}>{t('excel.close')}</Button>
      {#if !large && canMake}<Button onclick={start}><Icon name="key-fill" />{t('excel.new')}</Button>{/if}
    {/if}
  {/snippet}
</Sheet>

<style>
  .intro { display: block; line-height: 1.5; margin: 4px 0 12px; }
  .large { display: flex; gap: 12px; align-items: flex-start; padding: 12px 16px; border-radius: var(--radius-callout); background: var(--surface-sub); }
  .large p { margin: 0; font-size: var(--text-small); line-height: 1.5; color: var(--signal-warn); }
  .large .sign { display: inline-flex; font-size: 22px; color: var(--signal-warn); }
  .made { margin-top: 12px; padding: 14px; border-radius: var(--radius-md); background: var(--surface-sub); }
  .made-head { display: flex; gap: 8px; align-items: flex-start; margin: 0; font-size: var(--text-small); line-height: 1.5; }
  .made-head .sign { display: inline-flex; font-size: 18px; color: var(--text-secondary); margin-top: 1px; }
  .copy { display: flex; gap: 10px; align-items: flex-start; margin-top: 10px; }
  .n { flex: none; width: 22px; height: 22px; margin-top: 24px; border-radius: var(--radius-pill); background: var(--surface-solid); display: inline-flex; align-items: center; justify-content: center; font-size: var(--text-meta); font-weight: var(--weight-medium); }
  .what { flex: 1; min-width: 0; }
  .label { display: block; font-size: var(--text-meta); color: var(--text-muted); }
  .box { display: flex; align-items: center; gap: 10px; margin-top: 6px; padding: 10px 12px; border-radius: var(--radius-md); background: var(--surface-solid); }
  .value { flex: 1; font-size: 13px; word-break: break-all; }
  .warn { display: flex; gap: 8px; margin: 10px 0 0; font-size: var(--text-small); line-height: 1.5; }
  .warn .sign { display: inline-flex; color: var(--signal-warn); font-size: 17px; margin-top: 1px; }
  .steps-label { margin-top: 14px; }
  .steps { margin: 6px 0 0; padding-left: 20px; font-size: var(--text-small); line-height: 1.6; }
  .new { margin-top: 12px; }
  .hint { display: block; line-height: 1.5; }
  .yours { display: flex; align-items: baseline; gap: 10px; margin: 16px 0 8px; }
  .yours h3 { margin: 0; font-size: var(--text-section); font-weight: var(--weight-medium); }
  .keys { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .key { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: var(--radius-md); background: var(--surface-sub); }
  .key > :global(.icon) { color: var(--text-secondary); font-size: 16px; }
  .name { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .title { font-size: var(--text-small); font-weight: var(--weight-medium); }
  .stopped .title { text-decoration: line-through; color: var(--text-muted); }
  .confirm { font-size: var(--text-small); line-height: 1.5; }
  .confirm .sign { display: inline-flex; color: var(--signal-urgent); font-size: 18px; }
  .grow { flex: 1; }
  .soon { color: var(--signal-warn); }
  .problem { display: block; margin-top: 8px; color: var(--signal-urgent); }
  .all { display: block; line-height: 1.5; margin-top: 10px; }
  .all a { color: var(--text-primary); text-underline-offset: 3px; }
</style>
