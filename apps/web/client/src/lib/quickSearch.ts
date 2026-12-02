/** The parameter of an address of Data Hub that opens the quick window with words typed in (DEC-UX-379). */
export const QUICK_SEARCH = 'quick-search';

/** At most this many characters of a link are typed in; the search is a few words. */
const LONGEST = 200;

/**
 * What an address asks the quick window to search (DEC-UX-379): `?quick-search=leads` on any page opens it with "leads"
 * typed in, an empty value opens it empty. Also the address without it, so that reloading or going back does not open it
 * again; its other parameters stay. Null when the address does not ask.
 */
export function quickSearchOf(path: string): { words: string; rest: string } | null {
  const url = new URL(path, 'https://datahub.invalid');
  if (!url.searchParams.has(QUICK_SEARCH)) return null;
  const words = (url.searchParams.get(QUICK_SEARCH) ?? '').slice(0, LONGEST);
  url.searchParams.delete(QUICK_SEARCH);
  const search = url.searchParams.toString();
  return { words, rest: `${url.pathname}${search ? `?${search}` : ''}${url.hash}` };
}
