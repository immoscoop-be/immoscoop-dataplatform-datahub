<script lang="ts">
  import { untrack } from 'svelte';
  import Sheet from '@datahub/ui/containers/Sheet.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import Segmented from '@datahub/ui/primitives/Segmented.svelte';
  import { type Conversation, LIST_ASKED, type MessagesClient, SUBJECT_TITLES, WRITTEN_ON, type WrittenKind, type WrittenOn } from '../lib/messages.js';
  import AskListForm from './AskListForm.svelte';
  import DescriptionReport from './DescriptionReport.svelte';
  import MessageComposer from './MessageComposer.svelte';
  import MessageThread, { KIND_NAMES } from './MessageThread.svelte';
  import RequestDecision from './RequestDecision.svelte';

  /**
   * The Messages on a Collection, a Resource or a Lens, in a slide-in over its page (DEC-UX-29, FR-CV-07): on
   * top a new Message, its kind and who gets a notification; chips by kind; the Messages with their replies;
   * at the bottom that everyone who may see the object sees them, and the way to the Message Centre. It is
   * the Message Centre filtered on the object (DEC-CV-02): what a person writes on it.
   */
  let {
    subject,
    meta,
    owner,
    messages,
    client,
    onchanged,
    onclose,
    writes = ['question', 'remark', 'signal'],
    start = null,
    report = null,
    onreported,
    ask = null,
    onasked,
    decides = false,
  }: {
    /** The kinds of Message the User may write (`messages.write`, DEC-PL-04); none hides the new Message. */
    writes?: readonly string[];
    subject: { kind: WrittenOn; id: string; name: string };
    /** Under its name, such as its kind and its Collection. */
    meta: string;
    /** The name of its Owner Unit, who gets a notification; null when it has none. */
    owner: string | null;
    /** What a person wrote on it: undefined while it is read. */
    messages: readonly Conversation[] | undefined;
    client: MessagesClient;
    /** After a Message or a reply, the page reads its Messages again. */
    onchanged: () => void;
    onclose: () => void;
    /** The kind to write, when the quick window asked for one, such as Add a Remark (DEC-UX-257). */
    start?: WrittenKind | null;
    /**
     * A description from dbt reported as wrong, when "Seems wrong?" opened the slide-in: its form takes the place of a
     * new Message (FR-CV-17, DEC-UX-338).
     */
    report?: { field: string | null; quoted: string; should: string } | null;
    /** The form is sent or cancelled: a new Message is back on top. */
    onreported?: () => void;
    /**
     * A list of an Entity to ask the Data Team for, when Ask the Data Team on Relationships hold opened the slide-in: its
     * form takes the place of a new Message (DEC-ED-60, MSG-RES-12). `entity` is how the row names the Entity.
     */
    ask?: { field: string; identity: string; entity?: string } | null;
    /** The form is sent, or cancelled, with the Request when it was sent: a new Message is back on top. */
    onasked?: (request: Conversation | null) => void;
    /** The User decides on Requests (`requests.decide`): a Request about a description from dbt takes it here. */
    decides?: boolean;
  } = $props();

  const kinds = $derived(WRITTEN_ON[subject.kind]);
  const PLACEHOLDERS: Record<WrittenKind, string> = { question: 'messages.placeholder.question', remark: 'messages.placeholder.remark', signal: 'messages.placeholder.signal' };
  const kindName = $derived(SUBJECT_TITLES[subject.kind]);
  /** The kinds the User may write here. */
  const writable = $derived(kinds.filter((value) => writes.includes(value)));
  let kind = $state<WrittenKind>(untrack(() => start ?? 'question'));
  $effect(() => {
    if (writable.length > 0 && !writable.includes(kind)) kind = writable[0]!;
  });
  type Chip = 'all' | WrittenKind | 'request';
  let chip = $state<Chip>('all');
  const shown = $derived((messages ?? []).filter((message) => chip === 'all' || message.kind === chip));
  const count = (of: Chip) => (messages ?? []).filter((message) => of === 'all' || message.kind === of).length;
  /** The chips: Requests only once a description from dbt was reported on it (FR-CV-17). */
  const chips = $derived<Chip[]>(['all', ...(count('request') > 0 ? (['request'] as const) : []), ...kinds]);

  /** Who a new Message notifies (FR-CV-03): a Signal also the Data Team. */
  const notify = $derived(
    kind === 'signal'
      ? owner
        ? t('messages.notify.ownerAndTeam', { owner })
        : t('messages.notify.team')
      : owner
        ? t('messages.notify.owner', { owner, kind: kindName })
        : t('messages.notify.team'),
  );
</script>

<Sheet title={subject.name} {onclose}>
  {#snippet top()}<p class="meta over">{t('messages.sheet.title', { kind: kindName })}</p>{/snippet}
  {#snippet head()}<p class="meta">{meta}</p>{/snippet}
  {#if report}
    {#key report}
      <DescriptionReport
        field={report.field}
        quoted={report.quoted}
        should={report.should}
        {owner}
        oncancel={() => onreported?.()}
        onsend={async (text, should) => {
          try {
            await client.report(subject.id, { field: report.field, text, should });
            onchanged();
            onreported?.();
            return true;
          } catch (error) {
            console.error('The description could not be reported', error);
            return false;
          }
        }}
      />
    {/key}
  {:else if ask}
    {#key ask}
      <AskListForm
        field={ask.field}
        identity={ask.identity}
        entity={ask.entity}
        subject={subject.name}
        {owner}
        oncancel={() => onasked?.(null)}
        onsend={async (text) => {
          try {
            const answer = await client.askList(subject.id, { field: ask.field, identity: ask.identity, text });
            if (answer.outcome === 'listed') return { listed: answer.list };
            onchanged();
            onasked?.(answer.message);
            return 'sent';
          } catch (error) {
            console.error('The list could not be asked for', error);
            return 'failed';
          }
        }}
      />
    {/key}
  {:else if writable.length > 0}
  <MessageComposer
    label={t('messages.new')}
    kinds={writable.map((value) => ({ value, label: KIND_NAMES[value] }))}
    bind:kind
    autofocus
    placeholder={t(PLACEHOLDERS[kind], { kind: kindName })}
    {notify}
    button={t('messages.post')}
    onsend={async (text) => {
      try {
        await client.write(subject, kind, text);
        onchanged();
        return true;
      } catch (error) {
        console.error('The Message could not be posted', error);
        return false;
      }
    }}
  />
  {/if}
  <div class="chips">
    <Segmented
      options={chips.map((value) => ({ value, label: `${value === 'all' ? t('messages.all') : `${KIND_NAMES[value]}s`} ${count(value)}` }))}
      bind:value={chip}
      label={t('messages.kind')}
    />
  </div>
  <div class="list">
    {#if messages === undefined}
      <Loading />
    {:else if shown.length === 0}
      <p class="meta none">{t('messages.sheet.none', { kind: kindName })}</p>
    {:else}
      {#each shown as message (message.id)}
        <MessageThread
          {message}
          notify={message.mine ? t('messages.notify.replyOwn') : t('messages.notify.reply', { writer: message.writer?.name ?? 'Data Hub' })}
          onreply={async (text) => {
            try {
              await client.reply(message.id, text);
              onchanged();
              return true;
            } catch (error) {
              console.error('The reply could not be posted', error);
              return false;
            }
          }}
          onclose={async (text) => {
            try {
              await client.close(message.id, text);
              onchanged();
              return true;
            } catch (error) {
              console.error('The Message could not be closed', error);
              return false;
            }
          }}
          onjoin={async () => {
            try {
              await client.join(message.id);
              onchanged();
              return true;
            } catch (error) {
              console.error('The Request could not be joined', error);
              return false;
            }
          }}
          ondelete={async (id) => {
            try {
              await client.remove(id);
              onchanged();
              return true;
            } catch (error) {
              console.error('The Message could not be deleted', error);
              return false;
            }
          }}
          onreopen={async () => {
            try {
              await client.reopen(message.id);
              onchanged();
              return true;
            } catch (error) {
              console.error('The Message could not be reopened', error);
              return false;
            }
          }}
          onmark={async (mark, on) => {
            // A mark of the User alone (FR-CV-19): set or taken off at once, the slide-in read again.
            try {
              await client.mark(message.id, mark, on);
              onchanged();
            } catch (error) {
              console.error('The mark could not be saved', error);
            }
          }}
        />
        {#if decides && message.kind === 'request' && message.state === 'waiting'}
          <RequestDecision
            {message}
            note={t(message.type === LIST_ASKED ? 'messages.decision.list' : 'messages.decision.resource', { writer: message.writer?.name ?? '' })}
            ondecide={async (outcome, reason) => {
              await client.decide(message.id, outcome, reason);
              onchanged();
            }}
          />
        {/if}
      {/each}
    {/if}
  </div>
  {#snippet foot()}
    <p class="meta note">{t('messages.sheet.foot', { kind: kindName })}</p>
    <a class="link" href="/messages">{t('messages.toCentre')}<Icon name="arrow-right" /></a>
  {/snippet}
</Sheet>

<style>
  .over { display: block; margin: 0 0 2px; }
  .chips { margin-top: 14px; }
  /* Only the Messages scroll: the new Message and the chips stay on top, the foot at the bottom (.sheet-list in base.css) */
  .list { flex: 1; min-height: 0; overflow-y: auto; margin: 6px -4px 0; padding: 0 4px; }
  .none { padding: 12px 4px; }
  .note { flex: 1; margin: 0; }
  .link { display: inline-flex; align-items: center; gap: 5px; font-size: var(--text-small); color: var(--text-primary); text-decoration: none; }
  .link:hover { text-decoration: underline; }
</style>
