/**
 * The Dutch words of the business with their English term, so that a Dutch question finds the English texts about the
 * data (FR-CO-46, DEC-CO-28, DEC-DH-85): "kredietleads per bron" also searches "credit leads" and "source". The Data
 * Team extends this list with a pull request; it starts from the Domain Model and the words colleagues use in their
 * Questions. A Dutch word is matched whole, in lower case and without accents.
 */
export const DUTCH_TERMS: Readonly<Record<string, string>> = {
  kredietlead: 'credit lead',
  kredietleads: 'credit leads',
  krediet: 'credit',
  kredieten: 'credits',
  lening: 'loan',
  leningen: 'loans',
  woonlening: 'home loan',
  woonleningen: 'home loans',
  leadbron: 'lead source',
  leadbronnen: 'lead sources',
  bron: 'source',
  bronnen: 'sources',
  rente: 'interest rate',
  rentevoet: 'interest rate',
  simulatie: 'simulation',
  simulaties: 'simulations',
  pand: 'property',
  panden: 'properties',
  woning: 'property',
  woningen: 'properties',
  zoekertje: 'listing',
  zoekertjes: 'listings',
  aanbod: 'listings',
  kantoor: 'office',
  kantoren: 'offices',
  makelaar: 'agency',
  makelaars: 'agencies',
  makelaarskantoor: 'agency',
  vastgoedkantoor: 'agency',
  bedrijf: 'company',
  bedrijven: 'companies',
  klant: 'customer',
  klanten: 'customers',
  schatting: 'valuation',
  schattingsaanvraag: 'intake lead',
  schattingsaanvragen: 'intake leads',
  toewijzing: 'assignment',
  toewijzingen: 'assignments',
  gemeente: 'municipality',
  gemeenten: 'municipalities',
  gemeentes: 'municipalities',
  regio: 'region',
  regios: 'regions',
  provincie: 'province',
  stad: 'city',
  steden: 'cities',
  postcode: 'postal code',
  postcodes: 'postal codes',
  dekking: 'coverage',
  zuiverheid: 'purity',
  bezoeker: 'visitor',
  bezoekers: 'visitors',
  gebruiker: 'user',
  gebruikers: 'users',
  sessie: 'session',
  sessies: 'sessions',
  dag: 'day',
  dagen: 'days',
  dagelijks: 'daily',
  maand: 'month',
  maanden: 'months',
  maandelijks: 'monthly',
  jaar: 'year',
  jaren: 'years',
  wekelijks: 'weekly',
};

/**
 * Common Dutch words, which count for nothing in a search, as common English words already do: "hoeveel" or "per" in a
 * question found nearly every text before (FR-CO-46).
 */
export const DUTCH_COMMON: ReadonlySet<string> = new Set(
  [
    'aan', 'aantal', 'al', 'alle', 'als', 'bij', 'dan', 'dat', 'de', 'deze', 'die', 'dit', 'door', 'een', 'en', 'er', 'geef',
    'graag', 'had', 'heb', 'hebben', 'heeft', 'het', 'hoe', 'hoeveel', 'hun', 'ik', 'in', 'is', 'je', 'kan', 'kun', 'kunnen',
    'maar', 'me', 'met', 'mijn', 'na', 'naar', 'niet', 'nog', 'of', 'om', 'onze', 'ook', 'op', 'over', 'per', 'te', 'tot',
    'tussen', 'uit', 'van', 'vanaf', 'voor', 'waar', 'waarom', 'wat', 'we', 'welk', 'welke', 'werd', 'wie', 'wil', 'wordt',
    'zijn', 'zo', 'zou',
  ],
);

/** A word as the search compares it: lower case, without accents. */
const plain = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * A question as Data Hub searches it (FR-CO-46): the English term of each Dutch word of the business first, then the
 * words of the question without the common Dutch ones. The English terms come first, so that the last word of the
 * question is still the one being typed, which also counts as the start of a word (DEC-UX-267). A question of common
 * words only finds nothing, as one of common English words.
 */
export function withEnglishTerms(question: string): string {
  const words = [...question.matchAll(/[\p{L}\p{N}_]+/gu)].map((match) => match[0]);
  const kept = words.filter((word) => !DUTCH_COMMON.has(plain(word)));
  if (kept.length === 0) return '';
  const english = [...new Set(kept.flatMap((word) => DUTCH_TERMS[plain(word)] ?? []))];
  return [...english, ...kept].join(' ');
}
