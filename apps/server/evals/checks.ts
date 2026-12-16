/** Automatic checks for eval answers: simple, deterministic, and each saying what it found. */

export interface CheckResult {
  name: string
  ok: boolean
  detail?: string
}

export const check = (name: string, ok: boolean, detail?: string): CheckResult => ({ name, ok, detail })

/**
 * The app's math style (MATH_STYLE in prompts.ts): $…$ and $$…$$ only, no \(…\) or \[…\], no \displaystyle, and word
 * subscripts in \text{…}. Returns what breaks it.
 */
export function mathStyleProblems(texts: string[]): string[] {
  const all = texts.join('\n')
  const problems: string[] = []
  if (/\\\(|\\\)|\\\[|\\\]/.test(all)) problems.push('uses \\( \\) or \\[ \\] instead of $')
  if (all.includes('\\displaystyle')) problems.push('uses \\displaystyle')
  const word = /_\{([a-zA-Z]{2,})\}/.exec(all)
  if (word) problems.push(`word subscript without \\text: _{${word[1]}}`)
  // Unbalanced dollars mean broken math somewhere (a lone price sign is unlikely in these notes).
  const dollars = (all.replace(/\$\$/g, '').match(/\$/g) ?? []).length
  if (dollars % 2) problems.push('an odd number of $ signs')
  return problems
}

export const mathStyle = (texts: string[]) => {
  const problems = mathStyleProblems(texts)
  return check('follows the math style', !problems.length, problems.join('; ') || undefined)
}

/** Share of letters that are Cyrillic: about 1 for Bulgarian text, about 0 for English. */
export function cyrillicShare(text: string): number {
  const letters = text.match(/\p{L}/gu) ?? []
  if (!letters.length) return 0
  return letters.filter((c) => /\p{Script=Cyrillic}/u.test(c)).length / letters.length
}

export const inBulgarian = (text: string) => {
  const share = cyrillicShare(text)
  return check('written in Bulgarian', share > 0.6, `${Math.round(share * 100)}% Cyrillic letters`)
}

export const inEnglish = (text: string) => {
  const share = cyrillicShare(text)
  return check('written in English', share < 0.05, `${Math.round(share * 100)}% Cyrillic letters`)
}

/** Words of a sentence, lowercased, for comparing questions. */
const words = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])

/** Share of words two texts have in common (Jaccard): near 1 means the same question again. */
export function overlap(a: string, b: string): number {
  const x = words(a)
  const y = words(b)
  const shared = [...x].filter((w) => y.has(w)).length
  return shared / (x.size + y.size - shared || 1)
}

export const within = (value: number, expected: number, tolerance = 0.005) =>
  Math.abs(value - expected) <= Math.abs(expected) * tolerance
