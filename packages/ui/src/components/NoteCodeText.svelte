<script lang="ts">
  import NoteCodeChip from './NoteCodeChip.svelte';
  import { codePieces, codesIn, useNotes } from './notes.js';

  /**
   * A text that is read, such as a Message or the body of a Note, with each Note Code in it as its chip, which opens the
   * Note (DEC-UX-416, DEC-UX-423). A code of a Note the User may not see, or that does not exist, stays the text it is,
   * so that it does not tell which; so does every code where the app gives no Notes.
   */
  let { text }: { text: string } = $props();

  const notes = useNotes();
  const codes = $derived(notes ? codesIn(text) : []);
  const pieces = $derived(codes.length ? codePieces(text) : [{ text }]);
  $effect(() => {
    if (codes.length) notes?.want(codes);
  });
</script>

{#each pieces as piece, index (index)}{#if 'code' in piece}{@const note = notes?.find(piece.code)}{#if note && notes}<NoteCodeChip {note} onopen={() => notes.open(piece.code)} />{:else}{piece.code}{/if}{:else}{piece.text}{/if}{/each}
