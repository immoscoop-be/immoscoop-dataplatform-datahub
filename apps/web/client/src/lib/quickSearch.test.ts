import { describe, expect, it } from 'vitest';
import { quickSearchOf } from './quickSearch.js';

describe('a link that opens the quick window searching (DEC-UX-379)', () => {
  it('takes the words of quick-search, on any page, and leaves the page without them', () => {
    expect(quickSearchOf('/?quick-search=query')).toEqual({ words: 'query', rest: '/' });
    expect(quickSearchOf('/query?quick-search=leads%20per%20week')).toEqual({ words: 'leads per week', rest: '/query' });
    expect(quickSearchOf('/collections?quick-search=lead+source')).toEqual({ words: 'lead source', rest: '/collections' });
  });

  it('keeps the other parameters of the address', () => {
    expect(quickSearchOf('/dig?selection=%5B%5D&quick-search=leads')).toEqual({ words: 'leads', rest: '/dig?selection=%5B%5D' });
  });

  it('opens it empty with an empty value, and asks nothing without the parameter', () => {
    expect(quickSearchOf('/query?quick-search=')).toEqual({ words: '', rest: '/query' });
    expect(quickSearchOf('/query?quick-search')).toEqual({ words: '', rest: '/query' });
    expect(quickSearchOf('/query?q=leads')).toBeNull();
    expect(quickSearchOf('/query')).toBeNull();
  });

  it('types in at most 200 characters', () => {
    expect(quickSearchOf(`/?quick-search=${'a'.repeat(500)}`)?.words).toHaveLength(200);
  });
});
