/** Russian spellings with ё/е and punctuation share a search form. */
export function normalizeCatalogSearch(value: string): string {
  return value.toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}

/** All words may be found in any of the descriptive fields, in any order. */
export function matchesCatalogSearch(query: string, fields: readonly string[]): boolean {
  const tokens=normalizeCatalogSearch(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const haystack=normalizeCatalogSearch(fields.join(' '));
  return tokens.every(token=>haystack.includes(token));
}
