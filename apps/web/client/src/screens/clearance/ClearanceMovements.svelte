<script lang="ts">
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { currentLanguage, t, tParts } from '@datahub/ui/foundations/texts.svelte.js';
  import { day } from '@datahub/ui/foundations/when.js';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import Segmented from '@datahub/ui/primitives/Segmented.svelte';
  import type { Catalogue } from '../../lib/catalogue.js';
  import { type ClearanceState, givesOf, type MovementHolding, type Movements } from '../../lib/clearance.js';
  import { clearancePath } from '../../lib/routes.js';
  import { type HolderInfo, holderName } from './holders.js';

  /**
   * The tab Movements of Who sees a Collection (FR-PL-30, DEC-PL-30): who joined or left a Group that holds one of its
   * Clearances, newest first, when, who did it, through which Clearance and what that gives, marked where it opens
   * personal data; the new Users of All Users counted per day, never named. All, those who joined, or those who left.
   */
  let {
    sees,
    catalogue,
    names,
  }: {
    sees: ClearanceState;
    catalogue: Pick<Catalogue, 'clearanceMovements'>;
    names: Readonly<Record<string, HolderInfo>>;
  } = $props();

  type Which = 'all' | 'joined' | 'left';
  let which: Which = $state('all');
  let read: Movements | undefined = $state();
  let failed = $state(false);

  $effect(() => {
    const id = sees.collection.id;
    read = undefined;
    failed = false;
    catalogue.clearanceMovements(id).then(
      (answer) => {
        if (id === sees.collection.id) read = answer;
      },
      () => {
        if (id === sees.collection.id) failed = true;
      },
    );
  });

  type Row = MovementHolding & { at: string; kind: 'joined' | 'left'; person: string; group: string; by: string | null; personal: boolean; count?: number };

  /** The movements and the days with new Users of All Users, newest first. */
  const rows = $derived.by((): Row[] => {
    if (!read) return [];
    const moves: Row[] = read.movements.map((one) => ({ ...one, person: one.person.name, group: holderName({ group: one.group }, names) }));
    const counted: Row[] = read.newUsers.map((one) => ({ ...one, at: `${one.day}T12:00:00Z`, kind: 'joined', person: '', group: 'All Users', by: null }));
    return [...moves, ...counted].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).filter((row) => which === 'all' || row.kind === which);
  });

  /** How far back catalogue looked, in days. */
  const days = $derived(read ? Math.round((Date.now() - Date.parse(read.since)) / 86_400_000) : 0);
  const nameOf = (id: string) => sees.resources.find((one) => one.id === id)?.displayName ?? id;
  const gives = (id: string) => {
    const clearance = sees.clearances.find((one) => one.id === id);
    return clearance ? givesOf(clearance, nameOf) : '';
  };
</script>

<div class="head">
  <p class="meta intro">{t('clearance.movements.intro', { collection: sees.collection.name })}</p>
  <Segmented
    options={[
      { value: 'all', label: t('clearance.movements.all') },
      { value: 'joined', label: t('clearance.movements.joined') },
      { value: 'left', label: t('clearance.movements.left') },
    ]}
    value={which}
    onchange={(value) => (which = value)}
    label={t('clearance.movements.which')}
  />
</div>

{#if failed}
  <p class="meta problem" role="alert">{t('clearance.movements.failed')}</p>
{:else if !read}
  <Loading />
{:else if rows.length === 0}
  <p class="meta">{t('clearance.movements.none', { days })}</p>
{:else}
  <ul class="moves" aria-label={t('clearance.tab.movements')}>
    {#each rows as row, index (index)}
      <li class="move">
        <span class="icon"><Icon name={row.kind === 'joined' ? 'user-plus' : 'user-minus'} /></span>
        <div>
          <div>
            {#each tParts(row.count !== undefined ? 'clearance.movements.newUsers' : row.kind === 'joined' ? 'clearance.movements.joinedGroup' : 'clearance.movements.leftGroup', { count: row.count ?? 0 }, row.count !== undefined ? { group: row.group } : { person: row.person, group: row.group }) as part, at (at)}{#if 'name' in part}<b>{part.name}</b>{:else}{part.text}{/if}{/each}
            {#if row.personal}<span class="tag"><Icon name="fingerprint-simple" />{t('clearance.movements.personal')}</span>{/if}
          </div>
          <span class="meta block">
            {row.count !== undefined ? t('clearance.movements.firstSignIn') : row.by ? t(row.kind === 'joined' ? 'clearance.movements.addedBy' : 'clearance.movements.takenOffBy', { by: row.by }) : t('clearance.movements.byDataHub')}
          </span>
          {#each row.clearances as clearance (clearance.id)}
            <span class="what block"><a href={clearancePath(sees.collection.id, clearance.id)}>{clearance.fullName}</a>{#if gives(clearance.id)}: {gives(clearance.id)}{/if}</span>
          {/each}
        </div>
        <span class="meta date">{day(row.at, currentLanguage())}</span>
      </li>
    {/each}
  </ul>
  <p class="meta foot">{t('clearance.movements.foot', { days })}</p>
{/if}

<style>
  .head { display: flex; align-items: center; gap: 14px; margin: 0 0 6px; flex-wrap: wrap; }
  .intro { flex: 1; margin: 0; }
  .problem { display: block; margin: 12px 0; }
  .moves { list-style: none; margin: 0; padding: 0; }
  .move { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; gap: 10px; padding: 12px 4px; border-bottom: 1px solid var(--tint-hover); font-size: var(--text-small); }
  .move:last-child { border-bottom: 0; }
  .move b { font-weight: var(--weight-medium); }
  .icon { display: inline-flex; font-size: 18px; color: var(--text-secondary); margin-top: 1px; }
  .what { margin-top: 4px; color: var(--text-secondary); }
  .date { white-space: nowrap; }
  .block { display: block; }
  .tag { display: inline-flex; align-items: center; gap: 3px; margin-left: 6px; font-size: var(--text-meta); color: var(--text-muted); }
  .foot { margin-top: 10px; }
</style>
