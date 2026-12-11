<script lang="ts">
  import type { NoteStep } from '@datahub/contracts/notes';
  import NoteSheet from '@datahub/ui/components/NoteSheet.svelte';
  import { type NoteDraft, type NoteRead, stepsTo } from '@datahub/ui/components/notes.js';
  import Toast from '@datahub/ui/components/Toast.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import { untrack } from 'svelte';
  import { NotFound } from '../lib/api.js';
  import type { Catalogue, ResourceDetail } from '../lib/catalogue.js';
  import { filterFieldsOf, originPath, probeName } from '../lib/notes.js';
  import { type NoteAsked, noteDesk, type NoteStart } from '../lib/notes.svelte.js';

  /**
   * The Note sheet over whatever page is open (DEC-UX-423): it reads the Note asked for by its code, with its Resource for
   * the fields its scope names, or opens a new Note on a Resource; it writes what the sheet saves, one Note at a time, and
   * reads it back with its history, so that the pages that list its Notes follow (FR-RC-41). A code that opens nothing
   * says so in one line, the same whether the Note does not exist or is not shared with the User (DEC-UX-32).
   */
  let { catalogue }: { catalogue: Catalogue } = $props();

  interface Shown {
    note: NoteRead | null;
    resource: ResourceDetail;
    canWrite: boolean;
    start: NoteStart;
    editing: boolean;
  }
  let shown = $state<Shown | undefined>();
  let missing = $state(0);

  $effect(() => {
    const asked = noteDesk.asked;
    untrack(() => void show(asked));
  });

  async function show(asked: NoteAsked | null): Promise<void> {
    if (!asked) {
      shown = undefined;
      return;
    }
    if (!('code' in asked)) {
      shown = { note: null, resource: asked.resource, canWrite: asked.canWrite, start: asked.start, editing: true };
      return;
    }
    try {
      const found = await catalogue.note(asked.code);
      const resource = asked.resource?.id === found.resource.id ? asked.resource : await catalogue.resource(found.resource.id);
      if (noteDesk.asked !== asked) return;
      noteDesk.learn([found.note]);
      shown = { note: found.note, resource, canWrite: found.canWrite, start: {}, editing: asked.editing ?? false };
    } catch (error) {
      if (noteDesk.asked !== asked) return;
      if (!(error instanceof NotFound)) console.error(`The Note ${asked.code} could not be read`, error);
      noteDesk.close();
      missing += 1;
    }
  }

  /** Reads a Note again after a write, with its history, and tells the pages of its Resource. */
  async function reread(code: string, resourceId: string): Promise<void> {
    noteDesk.wrote(resourceId);
    const found = await catalogue.note(code);
    noteDesk.learn([found.note]);
    if (shown?.resource.id === resourceId) shown = { ...shown, note: found.note, canWrite: found.canWrite, editing: false };
  }

  async function save(draft: NoteDraft): Promise<boolean> {
    const on = shown;
    if (!on) return false;
    let code = on.note?.code;
    try {
      if (!on.note) {
        const { type, title, body, conditions, about, origin } = draft;
        code = (await catalogue.addNote(on.resource.id, { type, title, body, conditions, about, origin, signal: null })).code;
      } else {
        await catalogue.changeNote(on.resource.id, on.note.code, { title: draft.title, body: draft.body, conditions: draft.conditions, about: draft.about });
        for (const step of stepsTo(on.note.type, on.note.status, draft.status)) await catalogue.stepNote(on.resource.id, on.note.code, step);
      }
      await reread(code as string, on.resource.id);
      return true;
    } catch (error) {
      console.error(`A Note of ${on.resource.displayName} could not be saved`, error);
      // What was written before it failed shows as it is now.
      if (code) await reread(code, on.resource.id).catch(() => undefined);
      return false;
    }
  }

  async function write(act: (resourceId: string, code: string) => Promise<unknown>): Promise<boolean> {
    const on = shown;
    if (!on?.note) return false;
    try {
      await act(on.resource.id, on.note.code);
      await reread(on.note.code, on.resource.id);
      return true;
    } catch (error) {
      console.error(`The Note ${on.note.code} could not be changed`, error);
      await reread(on.note.code, on.resource.id).catch(() => undefined);
      return false;
    }
  }

  const today = new Date().toISOString().slice(0, 10);
</script>

{#if shown}
  {@const on = shown}
  <NoteSheet
    note={on.note}
    resourceName={on.resource.displayName}
    fields={filterFieldsOf(on.resource)}
    canWrite={on.canWrite}
    editing={on.editing}
    start={on.start}
    {probeName}
    originHref={(origin) => originPath(on.resource.id, origin)}
    {today}
    onsave={save}
    onstep={(step: NoteStep) => write((id, code) => catalogue.stepNote(id, code, step))}
    onremove={() => write((id, code) => catalogue.removeNote(id, code))}
    onclose={() => noteDesk.close()}
  />
{/if}
<Toast key={missing} tone="failed">{t('notes.missing')}</Toast>
