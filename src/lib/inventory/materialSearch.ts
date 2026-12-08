/** Words from a search box. Empty input has no words. Matching is case-insensitive. */
export function searchWords(raw: string): string[] {
  return raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word.length > 0);
}

/**
 * Every word must appear somewhere in the text, in any order.
 * A hyphen, slash, or ampersand stays part of the word, so "tee 15" matches
 * "Tee-15mm" and "AC&R" matches "AC&R".
 * An empty query matches everything.
 */
export function textHasAllWords(haystack: string, raw: string): boolean {
  const words = searchWords(raw);
  if (words.length === 0) return true;
  const text = haystack.toLowerCase();
  return words.every((word) => text.includes(word));
}
