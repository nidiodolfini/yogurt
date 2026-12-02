import type { Spoken } from '../shared/spoken'

/**
 * The dictionary for a language among the ones Chromium has (session.availableSpellCheckerLanguages): its own tag, else
 * the bare language (Chromium reads pt with its pt-BR dictionary), else the language's likely country.
 */
export function dictionaryFor(tag: string, available: readonly string[]): string | undefined {
  let l: Intl.Locale
  try { l = new Intl.Locale(tag) } catch { return undefined }
  return [l.baseName, l.language, `${l.language}-${new Intl.Locale(l.language).maximize().region}`].find((c) => available.includes(c))
}

/**
 * What the spellchecker reads on Windows and Linux: the computer's languages, the interface's and the one spoken in
 * meetings. Chromium's own choice is the computer's alone, so someone with an English computer who writes in Portuguese
 * had every word underlined. A Mac's checker tells languages apart by itself and lists no dictionaries: [] there.
 */
export function spellcheckLanguages(o: { system: readonly string[]; ui: string; spoken: Spoken }, available: readonly string[]): string[] {
  // one dictionary a language, the first wins: the computer's en-US already reads the interface's en
  const byLanguage = new Map<string, string>()
  for (const tag of [...o.system, o.ui, ...(o.spoken === 'multi' ? [] : [o.spoken])]) {
    const dictionary = dictionaryFor(tag, available)
    const language = dictionary?.split('-')[0]
    if (dictionary && language && !byLanguage.has(language)) byLanguage.set(language, dictionary)
  }
  return [...byLanguage.values()]
}
