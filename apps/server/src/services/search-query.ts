/**
 * A Postgres `to_tsquery('simple', …)` string matching any term of a natural-language question.
 * `websearch_to_tsquery` requires every word, and the 'simple' config keeps stop words, so a
 * question like "what is the vis-viva equation" would only match chunks containing "what", "is"
 * and "the". OR-ing the terms and ranking by `ts_rank` puts chunks matching more terms first.
 * Returns null when the text has no searchable terms.
 *
 * With `beginnings`, a term of four letters or more also matches longer words that start with it ("orbit" finds
 * "orbits" and "orbital"), for words someone else chose, which need not have the form the notes use.
 */
export function anyTermQuery(
  text: string,
  { maxTerms = 32, beginnings = false }: { maxTerms?: number; beginnings?: boolean } = {},
): string | null {
  const terms = [...new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].slice(0, maxTerms)
  // Terms contain only letters and digits, so quoting them cannot inject tsquery operators.
  return terms.length
    ? terms.map((t) => `'${t}'${beginnings && t.length >= 4 ? ':*' : ''}`).join(' | ')
    : null
}
