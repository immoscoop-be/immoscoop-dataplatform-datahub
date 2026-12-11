import { describe, expect, it } from 'vitest';
import { DUTCH_TERMS, withEnglishTerms } from './searchTerms.js';

describe('a Dutch question, as Data Hub searches it (FR-CO-46, DEC-CO-28)', () => {
  it('adds the English term of each Dutch word of the business, first, and leaves the common Dutch words out', () => {
    expect(withEnglishTerms('hoeveel kredietleads per bron per week')).toBe('credit leads source kredietleads bron week');
    expect(withEnglishTerms('Hoeveel panden per gemeente?')).toBe('properties municipality panden gemeente');
  });

  it('keeps the last word last, as it may still be typed, and an English question as it is', () => {
    expect(withEnglishTerms('kredietleads per bro').split(' ').at(-1)).toBe('bro');
    expect(withEnglishTerms('credit leads per source per week')).toBe('credit leads source week');
    // Names are searched as they are written.
    expect(withEnglishTerms('collectorDatetime of attribute_label')).toBe('collectorDatetime attribute_label');
  });

  it('matches a Dutch word whole, in any case and without accents, and makes a question of common words only empty', () => {
    expect(withEnglishTerms('Kredietleads')).toBe('credit leads Kredietleads');
    expect(withEnglishTerms('hoeveel per')).toBe('');
    expect(withEnglishTerms('')).toBe('');
    // Every term is written as a whole word in lower case, so that it can match.
    for (const [dutch, english] of Object.entries(DUTCH_TERMS)) {
      expect(dutch).toBe(dutch.toLowerCase());
      expect(english.trim()).toBe(english);
    }
  });
});
