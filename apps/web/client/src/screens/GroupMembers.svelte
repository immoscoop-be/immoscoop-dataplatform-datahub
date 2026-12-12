<script lang="ts">
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { ago, day } from '@datahub/ui/foundations/when.js';
  import Avatar from '@datahub/ui/primitives/Avatar.svelte';
  import IconButton from '@datahub/ui/primitives/IconButton.svelte';
  import { Refused } from '../lib/api.js';
  import { changeItems, type GroupGets, type PersonChanges } from '../lib/groupGets.js';
  import { initialsOfMember, isAddress } from '../lib/groups.js';
  import type { GroupDetail, GroupMember, Identity, Person } from '../lib/identity.js';
  import GroupChanges from './GroupChanges.svelte';

  /**
   * The members of a Group opened (FR-UM-15): each with their name, address and since when; "has not signed in yet"
   * for a colleague added by address before their first sign-in (OP-UX-70), greyed with "cannot sign in" for one who
   * left. Whoever manages it adds a colleague from a field above the list, which suggests while typing, by name or
   * address; the colleague is in it at once, marked "added by you". A cross takes someone out.
   *
   * Once the Group holds a Clearance (FR-PL-34, DEC-UX-456), each suggestion says what the Group changes for that
   * colleague; the hover on the cross what they lose; and the row of someone added or taken out what changed for them,
   * with Undo until the page is left. Another Group is never named: "through another Group".
   */
  let {
    group,
    me,
    identity,
    held,
    explain,
    onchanged,
  }: {
    group: GroupDetail;
    me: { sub: string; email: string; name: string };
    identity: Pick<Identity, 'addMember' | 'removeMember' | 'people'>;
    /** What the members get, per Collection: undefined while it comes or when catalogue did not say. */
    held?: readonly GroupGets[] | undefined;
    /** What being in the Group changes for colleagues, by their address, from catalogue. */
    explain?: (emails: readonly string[]) => Promise<PersonChanges[]>;
    onchanged: (group: GroupDetail, how?: { membership?: boolean }) => void;
  } = $props();

  const language = $derived(currentLanguage());
  const mine = (email: string) => email.toLowerCase() === me.email.toLowerCase();

  let typed = $state('');
  /** The colleagues whose name or address holds what was typed, for what was typed. */
  let found: { for: string; people: Person[] } | undefined = $state();
  let suggesting = $state(false);
  let busy = $state(false);
  let problem = $state('');
  /** The addresses added here, which their row marks "added by you". */
  let addedHere: string[] = $state([]);
  /** Who was taken out here, by address and name: their row stays, with Undo, until the page is left. */
  let removedHere: { email: string; name: string }[] = $state([]);

  /** The most colleagues catalogue is asked about at once. */
  const ASKED_MAX = 20;
  /** Whether what the Group changes for someone is said: it holds a Clearance, and who may change it sees the page. */
  const says = $derived(group.mayChange && explain !== undefined && (held?.length ?? 0) > 0);
  /** What the Group changes for a colleague, by address, once catalogue answered; null when it did not. */
  let changes: Record<string, PersonChanges | null> = $state({});
  const asking = new Set<string>();

  /** Asks catalogue what the Group changes for these colleagues, each once. */
  function ask(emails: readonly string[]): void {
    if (!says || !explain) return;
    const wanted = [...new Set(emails.map((email) => email.toLowerCase()))].filter((email) => !(email in changes) && !asking.has(email)).slice(0, ASKED_MAX);
    if (wanted.length === 0) return;
    wanted.forEach((email) => asking.add(email));
    explain(wanted).then(
      (people) => {
        const found: Record<string, PersonChanges | null> = Object.fromEntries(wanted.map((email) => [email, null]));
        people.forEach((person) => (found[person.email] = person));
        changes = { ...changes, ...found };
      },
      (error: unknown) => {
        console.error(`What ${group.name} changes for a colleague could not be read`, error);
        changes = { ...changes, ...Object.fromEntries(wanted.map((email) => [email, null])) };
      },
    ).finally(() => wanted.forEach((email) => asking.delete(email)));
  }
  const itemsOf = (email: string, way: 'add' | 'remove', short = false) => {
    const person = changes[email.toLowerCase()];
    return person ? changeItems(person, held ?? [], way, group.name, short) : undefined;
  };

  const wanted = $derived(typed.trim());
  // identity suggests from two characters on, a moment after the User stops typing.
  $effect(() => {
    const q = wanted;
    if (q.length < 2) return;
    const timer = setTimeout(() => {
      identity.people(q).then(
        (people) => wanted === q && (found = { for: q, people }),
        (error: unknown) => console.error('No colleagues could be suggested', error),
      );
    }, 200);
    return () => clearTimeout(timer);
  });

  /** The suggestions: the colleagues found, and what was typed when it is an address no colleague has yet (OP-UX-70). */
  const suggestions = $derived.by(() => {
    if (wanted.length < 2) return [];
    const people = found?.for === wanted ? found.people : [];
    const address = wanted.toLowerCase();
    return isAddress(wanted) && !people.some((person) => person.email === address) ? [...people, { email: address, name: '' }] : people;
  });
  const memberOf = (email: string): GroupMember | undefined => group.members.find((member) => member.email === email.toLowerCase());
  // What the Group changes for each colleague suggested who is not in it yet.
  $effect(() => {
    if (suggesting) ask(suggestions.filter((person) => !memberOf(person.email)).map((person) => person.email));
  });

  async function add(email: string): Promise<void> {
    busy = true;
    problem = '';
    try {
      const saved = await identity.addMember(group.id, email);
      addedHere = [...addedHere.filter((one) => one !== email.toLowerCase()), email.toLowerCase()];
      removedHere = removedHere.filter((one) => one.email !== email.toLowerCase());
      [typed, found, suggesting] = ['', undefined, false];
      ask([email]);
      onchanged(saved, { membership: mine(email) });
    } catch (error) {
      console.error(`${email} could not be added to ${group.name}`, error);
      problem = t(error instanceof Refused && error.code === 'invalid_email' ? 'group.add.invalid' : 'group.failed');
    }
    busy = false;
  }

  /** Takes someone out; their row stays, with what they lose and Undo, unless it undoes adding them here. */
  async function remove(member: GroupMember, undoing = false): Promise<void> {
    problem = '';
    hovered = undefined;
    try {
      const saved = await identity.removeMember(group.id, member.email);
      addedHere = addedHere.filter((one) => one !== member.email);
      if (!undoing) removedHere = [...removedHere.filter((one) => one.email !== member.email), { email: member.email, name: member.name ?? member.email }];
      onchanged(saved, { membership: mine(member.email) });
    } catch (error) {
      console.error(`${member.email} could not be taken out of ${group.name}`, error);
      problem = t('group.failed');
    }
  }

  /** Puts someone taken out here back. */
  async function undoOut(email: string): Promise<void> {
    problem = '';
    try {
      const saved = await identity.addMember(group.id, email);
      removedHere = removedHere.filter((one) => one.email !== email);
      onchanged(saved, { membership: mine(email) });
    } catch (error) {
      console.error(`${email} could not be put back in ${group.name}`, error);
      problem = t('group.failed');
    }
  }

  /** The member whose cross the pointer or the focus is on, for what they lose. */
  let hovered: string | undefined = $state();
  function hover(email: string): void {
    hovered = email;
    ask([email]);
  }

  /** The members, with who was taken out here among them, in the order of their names. */
  const rows = $derived.by(() => {
    const out = removedHere.filter((one) => !memberOf(one.email));
    const sorted: ({ member: GroupMember } | { out: { email: string; name: string } })[] = [];
    for (const member of group.members) {
      const key = member.name ?? member.email;
      while (out.length > 0 && out[0]!.name.localeCompare(key, undefined, { sensitivity: 'base' }) < 0) sorted.push({ out: out.shift()! });
      sorted.push({ member });
    }
    return [...sorted, ...out.map((one) => ({ out: one }))];
  });

  function keydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      suggesting = false;
    } else if (event.key === 'Enter') {
      event.preventDefault();
      // Enter adds the one colleague suggested, or the address typed.
      const addable = suggestions.filter((person) => !memberOf(person.email));
      const chosen = addable.find((person) => person.email === wanted.toLowerCase()) ?? (addable.length === 1 ? addable[0] : undefined);
      if (chosen && !busy) add(chosen.email);
    } else {
      suggesting = true;
    }
  }

  /** What stands under a member's name: their address, whether they signed in, and since when, for whoever manages it. */
  function metaOf(member: GroupMember): string {
    return [
      member.name ? member.email : null,
      member.signedIn ? null : t('group.add.pending'),
      group.mayChange ? (addedHere.includes(member.email) ? ago(member.addedAt, language) : t('group.member.since', { day: day(member.addedAt, language) })) : null,
    ]
      .filter((part) => part !== null)
      .join(' · ');
  }
</script>

{#if group.mayChange}
  <div class="adding" onfocusout={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && (suggesting = false)}>
    <label class="add">
      <span class="glyph"><Icon name="user-plus" /></span>
      <input {...NO_PASSWORD_MANAGER} type="text" bind:value={typed} placeholder={t('group.add')} aria-label={t('group.add')} autocomplete="off" disabled={busy} onkeydown={keydown} onfocus={() => (suggesting = true)} />
    </label>
    {#if suggesting && wanted.length >= 2}
      <!-- Suggestions while typing (FR-UM-15). -->
      <div class="suggest">
        {#each suggestions as person (person.email)}
          {@const member = memberOf(person.email)}
          {#if member}
            <div class="person">
              <Avatar initials={initialsOfMember(person.name || null, person.email)} size="mini" />
              <span class="who"><span class="item-title">{person.name || person.email}</span><span class="meta">{person.email}</span></span>
              <span class="pill">{t(addedHere.includes(member.email) ? 'group.add.added' : 'group.add.in')}</span>
            </div>
          {:else}
            <button type="button" class="person pick" disabled={busy} onclick={() => add(person.email)}>
              <Avatar initials={initialsOfMember(person.name || null, person.email)} size="mini" />
              <span class="who">
                <span class="item-title">{person.name || person.email}</span>
                <span class="meta">{person.name ? person.email : t('group.add.pending')}</span>
                {#if says}
                  {@const items = itemsOf(person.email, 'add', true)}
                  {#if items && items.length > 0}<GroupChanges {items} short />{/if}
                {/if}
              </span>
              <span class="plus"><Icon name="plus" /></span>
            </button>
          {/if}
        {/each}
        <p class="meta note">{says ? t('group.gets.addNote', { group: group.name }) : t('group.add.note')}</p>
      </div>
    {/if}
  </div>
  {#if problem}<p class="warn" role="alert">{problem}</p>{/if}
{/if}

<div class="members">
  {#each rows as row ('member' in row ? row.member.email : `out:${row.out.email}`)}
    {#if 'member' in row}
      {@const member = row.member}
      {@const added = group.mayChange && addedHere.includes(member.email)}
      <div class="member" class:gone={!member.active} class:changed={added}>
        <Avatar initials={initialsOfMember(member.name, member.email)} size="mini" />
        <div class="who">
          <span class="item-title">
            {member.name ?? member.email}
            {#if mine(member.email)}<span class="pill">{t('users.you')}</span>{/if}
            {#if !member.active}<span class="pill">{t('admin.users.gone')}</span>{/if}
            {#if added}<span class="chg">{t('group.member.addedByYou')}</span>{/if}
          </span>
          <span class="meta">{metaOf(member)}</span>
          {#if added && says}{@render after(member.email, 'add')}{/if}
        </div>
        {#if added}
          <button type="button" class="undo" aria-label={t('group.gets.undoAdd', { name: member.name ?? member.email })} onclick={() => remove(member, true)}>{t('group.gets.undo')}</button>
        {/if}
        {#if group.mayChange}
          <div class="out" role="presentation" onmouseenter={() => says && hover(member.email)} onmouseleave={() => (hovered = undefined)} onfocusin={() => says && hover(member.email)} onfocusout={() => (hovered = undefined)}>
            <IconButton icon="x" label={t('group.member.out', { name: member.name ?? member.email, group: group.name })} onclick={() => remove(member)} />
            {#if says && hovered === member.email}
              <!-- The hover on the cross: what they lose (DEC-UX-456). -->
              {@const items = itemsOf(member.email, 'remove')}
              <div class="tip" role="tooltip">
                <b>{t('group.gets.outTitle', { name: member.name ?? member.email, group: group.name })}</b>
                {#if items === undefined}
                  {changes[member.email] === null ? '' : t('group.gets.reading')}
                {:else if !changes[member.email]?.active}
                  {t('group.gets.gone')}
                {:else if items.length === 0}
                  {t('group.gets.nothing')}
                {:else}
                  {t(items.every((item) => item.kind === 'loss') ? 'group.gets.lose' : 'group.gets.changes')}
                  <GroupChanges {items} />
                {/if}
              </div>
            {/if}
          </div>
        {/if}
      </div>
    {:else if group.mayChange}
      <!-- Taken out here: what they lose, with Undo until the page is left (DEC-UX-456). -->
      {@const out = row.out}
      <div class="member changed taken">
        <span class="minus"><Icon name="user-minus" /></span>
        <div class="who">
          <span><b>{out.name}</b> {t(says ? 'group.gets.outBy' : 'group.gets.outByBare')}</span>
          {#if says}{@render after(out.email, 'remove')}{/if}
        </div>
        <button type="button" class="undo" aria-label={t('group.gets.undoOut', { name: out.name })} onclick={() => undoOut(out.email)}>{t('group.gets.undo')}</button>
      </div>
    {/if}
  {/each}
</div>
{#if group.mayChange}<p class="meta note">{t('group.member.note')}</p>{/if}

{#snippet after(email: string, way: 'add' | 'remove')}
  {@const person = changes[email]}
  {@const items = itemsOf(email, way)}
  {#if person && !person.active}
    <div class="meta said">{t('group.gets.gone')}</div>
  {:else if items && items.length === 0}
    <div class="meta said">{t('group.gets.nothing')}</div>
  {:else if items}
    <div class="said"><GroupChanges {items} lead={person && !person.signedIn ? t('group.gets.firstSignIn') : undefined} /></div>
  {/if}
{/snippet}

<style>
  .adding { position: relative; margin: 6px 0 4px; }
  .add { display: flex; align-items: center; gap: 8px; border-radius: var(--radius-field); padding: 9px 12px; background: var(--card); color: var(--text-muted); }
  .glyph { display: inline-flex; font-size: 15px; }
  .add input { all: unset; flex: 1; min-width: 0; font: var(--text-small) var(--font-family); color: var(--text-primary); }
  .add input::placeholder { color: var(--text-muted); }
  .add:focus-within { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .suggest { position: absolute; left: 0; right: 0; top: calc(100% + 4px); z-index: 5; padding: 6px; border-radius: var(--radius-md); background: var(--surface-solid); box-shadow: var(--sheet-shadow); }
  .person { box-sizing: border-box; display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 6px; border-radius: var(--radius-md); font: inherit; color: inherit; text-align: left; }
  .pick { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 6px; border-radius: var(--radius-md); cursor: pointer; }
  .pick:hover, .pick:focus-visible { background: var(--tint-hover); }
  .plus { display: inline-flex; color: var(--text-muted); }
  .members { display: grid; }
  .member { display: flex; align-items: center; gap: 10px; padding: 8px 6px; border-radius: var(--radius-md); }
  .who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .item-title { font-size: var(--text-small); font-weight: var(--weight-medium); }
  .gone, .gone .item-title { color: var(--text-muted); }
  .pill { margin-left: 4px; font-size: 10px; font-weight: var(--weight-regular); color: var(--text-secondary); background: var(--tint-hover); padding: 2px 7px; border-radius: var(--radius-pill); white-space: nowrap; }
  .chg { margin-left: 4px; font-size: var(--text-meta); font-weight: var(--weight-regular); background: var(--surface-sub); color: var(--text-secondary); padding: 1px 8px; border-radius: var(--radius-pill); white-space: nowrap; }
  .note { display: block; margin: 6px 0 0; line-height: 1.5; }
  .suggest .note { padding: 6px 6px 2px; margin: 0; }
  .warn { margin: 4px 0; color: var(--signal-urgent); font-size: var(--text-small); }
  .changed { align-items: flex-start; background: var(--surface-sub); }
  .changed :global(.avatar) { margin-top: 2px; }
  .taken { font-size: var(--text-small); line-height: 1.5; color: var(--text-secondary); }
  .taken b { font-weight: var(--weight-medium); color: var(--text-primary); }
  .minus { display: inline-flex; flex: none; width: 24px; justify-content: center; margin-top: 2px; font-size: 18px; color: var(--text-muted); }
  .said { display: block; font-size: var(--text-meta); color: var(--text-secondary); }
  .undo { flex: none; border: 0; background: none; padding: 4px 6px; font: var(--text-small) var(--font-family); color: var(--text-primary); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; white-space: nowrap; }
  .undo:focus-visible { outline: 2px solid var(--text-secondary); }
  .out { position: relative; display: inline-flex; flex: none; }
  .tip { position: absolute; right: 0; top: 36px; z-index: 5; width: 330px; padding: 10px 12px; border-radius: var(--radius-md); background: var(--surface-solid); box-shadow: var(--sheet-shadow); font-size: var(--text-meta); line-height: 1.5; color: var(--text-primary); }
  .tip b { font-weight: var(--weight-medium); }
</style>
