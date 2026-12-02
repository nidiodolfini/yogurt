import { describe, expect, it } from 'vitest'
import { dictionaryFor, spellcheckLanguages } from '../src/main/spellcheck'

// a part of session.availableSpellCheckerLanguages: Chromium lists some bare languages (en, pt) next to their countries
const AVAILABLE = ['de', 'de-DE', 'en', 'en-AU', 'en-GB', 'en-US', 'es', 'es-419', 'fr', 'pt', 'pt-BR', 'pt-PT', 'sr']

describe('the spellchecker\'s languages', () => {
  it('an English computer with Portuguese spoken in meetings reads both', () => {
    expect(spellcheckLanguages({ system: ['en-US'], ui: 'en', spoken: 'pt' }, AVAILABLE)).toEqual(['en-US', 'pt'])
  })

  it('a language gets one dictionary, the first asked for, and Multi-language adds none', () => {
    expect(spellcheckLanguages({ system: ['pt-PT', 'en-US'], ui: 'pt-BR', spoken: 'pt' }, AVAILABLE)).toEqual(['pt-PT', 'en-US'])
    expect(spellcheckLanguages({ system: ['en-US'], ui: 'en', spoken: 'multi' }, AVAILABLE)).toEqual(['en-US'])
  })

  it('a Mac lists no dictionaries: nothing is set', () => {
    expect(spellcheckLanguages({ system: ['pt-BR'], ui: 'pt-BR', spoken: 'pt' }, [])).toEqual([])
  })

  it('a language is matched by its tag, else its bare language, else its likely country', () => {
    expect(dictionaryFor('pt-PT', AVAILABLE)).toBe('pt-PT')
    expect(dictionaryFor('de-AT', AVAILABLE)).toBe('de')
    expect(dictionaryFor('sr-Latn-RS', AVAILABLE)).toBe('sr')
    expect(dictionaryFor('es-CO', ['es-419', 'es-ES'])).toBe('es-ES')
    expect(dictionaryFor('zh-CN', AVAILABLE)).toBeUndefined()
    expect(dictionaryFor('', AVAILABLE)).toBeUndefined()
  })
})
