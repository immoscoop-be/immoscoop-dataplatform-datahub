import type { Language } from '@datahub/contracts/messages';

const LOCALES: Record<Language, string> = { nl: 'nl-BE', en: 'en-GB' };

/** Seconds in each unit, largest first, up to four weeks; beyond that a day is named instead. */
const UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/**
 * When something happened, as the language says it: "2 dagen geleden", "yesterday", "now"; after four
 * weeks, the day itself, such as "3 sep. 2026". No sentence of the interface, so no translation file.
 */
export function ago(at: Date | string, language: Language, now: Date = new Date()): string {
  const moment = typeof at === 'string' ? new Date(at) : at;
  const seconds = Math.round((moment.getTime() - now.getTime()) / 1000);
  if (seconds < -28 * 24 * 3600) {
    return new Intl.DateTimeFormat(LOCALES[language], { day: 'numeric', month: 'short', year: 'numeric' }).format(moment);
  }
  const relative = new Intl.RelativeTimeFormat(LOCALES[language], { numeric: 'auto' });
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) {
      return relative.format(Math.round(seconds / size), unit);
    }
  }
  return relative.format(0, 'second');
}

/** A day, such as "21 okt." or "3 Sep 2026" when it is in another year. */
export function day(at: Date | string, language: Language, now: Date = new Date()): string {
  const moment = typeof at === 'string' ? new Date(at) : at;
  const year = moment.getFullYear() === now.getFullYear() ? undefined : 'numeric';
  return new Intl.DateTimeFormat(LOCALES[language], { day: 'numeric', month: 'short', year }).format(moment);
}

/** How long ago a day was, as the language says it: "today", "gisteren", "3 days ago"; after four weeks, the day itself. */
export function daysAgo(date: string, language: Language, now: Date = new Date()): string {
  const days = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000);
  if (days > 28) {
    return day(`${date}T12:00:00Z`, language, now);
  }
  return new Intl.RelativeTimeFormat(LOCALES[language], { numeric: 'auto' }).format(-days, 'day');
}

/** A day as Data Hub writes it in a date field, its year always: "1 Apr 2024", "1 apr 2024" (DEC-UX-393). */
export function fullDay(date: string, language: Language): string {
  return new Intl.DateTimeFormat(LOCALES[language], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(`${date}T00:00:00Z`));
}

/** The months as they are typed, in Dutch and in English, short and in full, to their number. */
const MONTHS: Readonly<Record<string, number>> = Object.fromEntries(
  [
    ['jan', 'januari', 'january'],
    ['feb', 'februari', 'february'],
    ['mrt', 'maart', 'mar', 'march'],
    ['apr', 'april'],
    ['mei', 'may'],
    ['jun', 'juni', 'june'],
    ['jul', 'juli', 'july'],
    ['aug', 'augustus', 'august'],
    ['sep', 'sept', 'september'],
    ['okt', 'oktober', 'oct', 'october'],
    ['nov', 'november'],
    ['dec', 'december'],
  ].flatMap((names, index) => names.map((name) => [name, index + 1] as const)),
);

/** A day of the calendar as YYYY-MM-DD, or null when it does not exist, such as 31 Feb. */
function isoOf(year: number, month: number, dayOfMonth: number): string | null {
  const at = new Date(Date.UTC(year, month - 1, dayOfMonth));
  if (at.getUTCFullYear() !== year || at.getUTCMonth() !== month - 1 || at.getUTCDate() !== dayOfMonth) return null;
  return at.toISOString().slice(0, 10);
}

/**
 * A day typed in a date field, read day first as a Belgian colleague types it (DEC-UX-399): "1/4/2024", "1-4-24",
 * "1.4.2024", "1 apr 2024", "1 april", "1 Apr 2024" or "2024-04-01". Without a year, the year of today. Answers the day
 * as YYYY-MM-DD, '' for an empty field, or null for what is no day.
 */
export function parseDay(text: string, now: Date = new Date()): string | null {
  const typed = text.trim().toLowerCase().replace(/\s+/g, ' ');
  if (typed === '') return '';
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(typed);
  if (iso) return isoOf(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const fullYear = (year: string | undefined) => (year === undefined ? now.getFullYear() : year.length <= 2 ? 2000 + Number(year) : Number(year));
  const numbers = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/.exec(typed);
  if (numbers) return isoOf(fullYear(numbers[3]), Number(numbers[2]), Number(numbers[1]));
  const words = /^(\d{1,2})\.? ([a-z]+)\.?(?: (\d{2}|\d{4}))?$/.exec(typed);
  const named = words?.[2];
  const month = named === undefined ? undefined : MONTHS[named];
  if (words && month !== undefined) return isoOf(fullYear(words[3]), month, Number(words[1]));
  return null;
}
