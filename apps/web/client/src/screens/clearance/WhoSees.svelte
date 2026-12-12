<script lang="ts">
  import type { Holder } from '@datahub/contracts/clearance';
  import Callout from '@datahub/ui/containers/Callout.svelte';
  import Tabs from '@datahub/ui/containers/Tabs.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Chip from '@datahub/ui/primitives/Chip.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import { NotFound, Refused } from '../../lib/api.js';
  import type { Catalogue, Collection } from '../../lib/catalogue.js';
  import { type ClearanceState, notOfferedYet, type Unsaved } from '../../lib/clearance.js';
  import type { Identity } from '../../lib/identity.js';
  import { clearancePath, collectionPath, HOME, whoSeesPath, type WhoSeesTab } from '../../lib/routes.js';
  import SecondaryPage from '../../templates/SecondaryPage.svelte';
  import ClassificationList from './ClassificationList.svelte';
  import ClassificationPage from './ClassificationPage.svelte';
  import ClearanceList from './ClearanceList.svelte';
  import ClearanceMovements from './ClearanceMovements.svelte';
  import ClearancePage from './ClearancePage.svelte';
  import ClearanceTest from './ClearanceTest.svelte';
  import { type HolderInfo, holderKey } from './holders.js';

  /**
   * Who sees a Collection (FR-PL-25, DEC-UX-437): a governed secondary page, for whoever may manage its Clearances
   * (DEC-PL-27). Its tabs Clearances, Classifications and Test; a Clearance or a Classification opens inside its tab
   * (DEC-UX-438), and a change to a Clearance not saved yet shows in Test (DEC-PL-29). Movements shows who joined or left
   * the Groups that hold its Clearances (FR-PL-30). While Clearance has not started
   * for the Collection, a notice says it works as before (DEC-PL-35). It ships dark: reached by its address only, as the way in from the head of a Collection is still to
   * draw (OP-UX-175).
   */
  let {
    id,
    tab,
    open,
    making = false,
    resource,
    collection,
    catalogue,
    identity,
    groups,
    go,
  }: {
    id: string;
    tab: WhoSeesTab;
    /** The Clearance, by its ID, or the Classification, by its name, opened inside its tab. */
    open?: string;
    /** A new Clearance or Classification, inside its tab. */
    making?: boolean;
    /** The Resource Test starts from. */
    resource?: string;
    /** The Collection as the panel has it, for the name of its Owner Unit. */
    collection: Collection | undefined;
    catalogue: Catalogue;
    identity: Pick<Identity, 'group' | 'peopleByIds' | 'people'>;
    /** The Groups of the User, for the template One Group (FR-PL-28). */
    groups: readonly { id: string; name: string }[];
    go: (path: string) => void;
  } = $props();

  let sees: ClearanceState | undefined = $state();
  let problem: 'notFound' | 'refused' | 'failed' | undefined = $state();
  /** Who each holder is, by its key: its name, and its members for a Group. */
  let names: Record<string, HolderInfo> = $state({});
  /** A change to a Clearance not saved yet, which Test shows (DEC-PL-29). */
  let unsaved: Unsaved | undefined = $state();

  async function load(collectionId: string): Promise<void> {
    try {
      const read = await catalogue.clearanceState(collectionId);
      if (collectionId !== id) return;
      sees = read;
      problem = undefined;
      void nameHolders([{ group: read.collection.ownerUnitId }, ...read.clearances.flatMap((clearance) => clearance.holders)]);
    } catch (error) {
      if (collectionId !== id) return;
      problem = error instanceof NotFound ? 'notFound' : error instanceof Refused && error.status === 403 ? 'refused' : 'failed';
    }
  }

  /** Reads who these Groups and Users are, once each: those that hold a Clearance, and those its History names. */
  async function nameHolders(all: readonly Holder[]): Promise<void> {
    const groupIds = [...new Set(all.flatMap((holder) => ('group' in holder && holder.group !== '.datateam' && !names[holderKey(holder)] ? [holder.group] : [])))];
    const userIds = [...new Set(all.flatMap((holder) => ('user' in holder && !names[holderKey(holder)] ? [holder.user] : [])))];
    const found: Record<string, HolderInfo> = {};
    await Promise.all([
      ...groupIds.map(async (group) => {
        try {
          const detail = await identity.group(group);
          found[holderKey({ group })] = { name: detail.name, members: detail.memberCount, managedBy: detail.managedBy.id === detail.id ? null : detail.managedBy.name };
        } catch {
          // A Group that is gone keeps its ID as its name.
        }
      }),
      userIds.length > 0
        ? identity.peopleByIds(userIds).then(
            (people) => {
              for (const person of people) if (person.id) found[holderKey({ user: person.id })] = { name: person.name };
            },
            () => undefined,
          )
        : Promise.resolve(),
    ]);
    names = { ...names, ...found };
  }

  $effect(() => {
    const collectionId = id;
    sees = undefined;
    problem = undefined;
    unsaved = undefined;
    void load(collectionId);
  });

  const reload = () => load(id);
  const collectionName = $derived(sees?.collection.name ?? collection?.name ?? '');
  const ownerUnitName = $derived(collection?.ownerUnit.name ?? names[holderKey({ group: sees?.collection.ownerUnitId ?? '' })]?.name ?? '');
  const waiting = $derived(sees ? notOfferedYet(sees).length : 0);
  /** The Resources whose fields are not confirmed yet, while Clearance has not started (DEC-PL-35). */
  const unconfirmed = $derived(sees ? sees.resources.filter((one) => one.confirmed === null).length : 0);
  const nameOf = (resourceId: string) => sees?.resources.find((one) => one.id === resourceId)?.displayName ?? resourceId;
</script>

<SecondaryPage
  icon="shield-check"
  steps={[{ label: 'Collections', href: HOME }, { label: collectionName, href: collectionPath(id) }]}
  title={t('clearance.title', { collection: collectionName })}
>
  {#snippet lead()}{t('clearance.lead')}{/snippet}
  {#snippet chips()}
    <span class="seal"><Chip title={t('clearance.seal.title')}><Icon name="shield-check-fill" />{t('clearance.seal')}</Chip></span>
  {/snippet}
  {#snippet actions()}
    {#if sees}<Button onclick={() => go(clearancePath(id, 'new'))}><Icon name="plus" />{t('clearance.new')}</Button>{/if}
  {/snippet}

  {#if problem === 'notFound'}
    <p class="meta problem" role="alert">{t('clearance.notFound')}</p>
  {:else if problem === 'refused'}
    <p class="meta problem" role="alert">{t('clearance.refused')}</p>
  {:else if problem === 'failed'}
    <p class="meta problem" role="alert">{t('clearance.failed')}</p>
  {:else if sees}
    {#if sees.collection.startedAt === null}
      <!-- Until every Resource is confirmed, the Collection works as before (DEC-PL-35). -->
      <Callout icon="hourglass-medium-fill">
        {t('clearance.notStarted', { collection: collectionName, ownerUnit: ownerUnitName, visibility: sees.collection.visibility, waiting: unconfirmed })}
      </Callout>
    {/if}
    <Tabs
      label={t('clearance.title', { collection: collectionName })}
      current={tab}
      top="0"
      tabs={[
        { id: 'clearances', label: 'Clearances', href: whoSeesPath(id), count: sees.clearances.length },
        {
          id: 'classifications',
          label: 'Classifications',
          href: whoSeesPath(id, 'classifications'),
          count: sees.classifications.length,
          ...(waiting > 0 ? { countNeeds: true, title: t('clearance.notOffered.count', { count: waiting }) } : {}),
        },
        { id: 'test', label: t('clearance.tab.test'), href: whoSeesPath(id, 'test') },
        { id: 'movements', label: t('clearance.tab.movements'), href: whoSeesPath(id, 'movements') },
      ]}
    >
      <div class="pane">
        {#if tab === 'clearances' && (open !== undefined || making)}
          {#key `${open}:${making}`}
            <ClearancePage
              {sees}
              clearanceId={making ? undefined : open}
              {catalogue}
              {names}
              {ownerUnitName}
              {groups}
              findPeople={(q) => identity.people(q)}
              {unsaved}
              knowHolders={(holders) => void nameHolders(holders)}
              {go}
              onunsaved={(change) => (unsaved = change)}
              onsaved={reload}
            />
          {/key}
        {:else if tab === 'clearances'}
          <ClearanceList {sees} {names} {ownerUnitName} {nameOf} {go} />
        {:else if tab === 'classifications' && (open !== undefined || making)}
          <ClassificationPage {sees} name={making ? undefined : open} {catalogue} {go} onsaved={reload} />
        {:else if tab === 'classifications'}
          <ClassificationList {sees} {catalogue} {ownerUnitName} {go} onlabelled={reload} />
        {:else if tab === 'movements'}
          <ClearanceMovements {sees} {catalogue} {names} />
        {:else}
          <ClearanceTest {sees} {catalogue} {names} {ownerUnitName} findPeople={(q) => identity.people(q)} start={resource} {unsaved} {go} />
        {/if}
      </div>
    </Tabs>
  {:else}
    <Loading />
  {/if}
</SecondaryPage>

<style>
  .problem { display: block; margin: 18px 0; }
  .pane { padding: 18px 20px 22px; }
  .seal :global(.chip) { gap: 6px; }
  .seal :global(.icon) { color: var(--secondary-tint); }
</style>
