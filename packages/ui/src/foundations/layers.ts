import { getContext, setContext } from 'svelte';

/**
 * What a sheet holds knows it (Lay over): a floating window opened from inside a sheet, such as the window of a
 * Parameter in the query sheet (DEC-UX-421), stands over that sheet rather than under its dimmed backdrop, and Escape in
 * it closes the window alone.
 */
const SHEET = Symbol('in a sheet');

/** Called by a sheet as it is made: what it holds is in a sheet. */
export function holdsSheet(): void {
  setContext(SHEET, true);
}

/** Whether the component being made is held by a sheet. */
export function inSheet(): boolean {
  return getContext<boolean | undefined>(SHEET) === true;
}
