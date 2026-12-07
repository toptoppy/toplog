import { describe, expect, it } from 'vitest'
import {
  THAI_MIN_BODY_CHARACTERS,
  countCharacters,
  isThaiLanguage,
  plainTextFromHtml,
  seriesOrderNote,
  thaiBodyCharacterCount,
  thaiTranslationWarnings,
  titlesMatch,
  writingMetricsLabel,
} from './thai-publishing'

const longThaiBody = `<p>${'ภาษาไทย'.repeat(100)}</p>`

describe('thai-publishing', () => {
  it('detects Thai language tags case-insensitively with region or script subtags', () => {
    expect(isThaiLanguage('th')).toBe(true)
    expect(isThaiLanguage('th-TH')).toBe(true)
    expect(isThaiLanguage('TH_th')).toBe(true)
    expect(isThaiLanguage('en')).toBe(false)
    expect(isThaiLanguage('')).toBe(false)
    expect(isThaiLanguage(undefined)).toBe(false)
  })

  it('counts non-whitespace characters instead of whitespace-separated words', () => {
    expect(countCharacters('ภาษาไทยไม่มีช่องว่าง')).toBe(20)
    expect(countCharacters('ก\u200Bข')).toBe(2)
    expect(countCharacters('  a b\n c ')).toBe(3)
    expect(thaiBodyCharacterCount('<p>สวัสดี</p><p>ชาวโลก</p>')).toBe(12)
  })

  it('strips scripts, styles, tags and common entities from article HTML', () => {
    const html = '<style>.x{}</style><script>alert(1)</script><p>A&nbsp;&amp;&nbsp;B</p>'
    expect(plainTextFromHtml(html)).toBe('A & B')
  })

  it('compares titles after normalizing case, punctuation and spacing', () => {
    expect(titlesMatch('Hello, World!', 'hello world')).toBe(true)
    expect(titlesMatch('สวัสดีโลก!', 'สวัสดีโลก')).toBe(true)
    expect(titlesMatch('Hello world', 'Hello there')).toBe(false)
    expect(titlesMatch('', '')).toBe(false)
  })

  it('labels Thai metrics with characters and no reading-time estimate', () => {
    const metrics = { words: 1, minutes: 1, characters: 640 }
    expect(writingMetricsLabel('th', metrics)).toBe('640 characters · reading time n/a')
    expect(writingMetricsLabel('th-TH', metrics, true)).toBe('640 chars · reading time n/a')
    expect(writingMetricsLabel('en', { words: 320, minutes: 2, characters: 1700 })).toBe(
      '320 words · 2 min read',
    )
    expect(writingMetricsLabel('en', { words: 320, minutes: 2, characters: 1700 }, true)).toBe(
      '320 words · 2 min',
    )
  })

  it('reports no warnings for a complete Thai translation', () => {
    expect(
      thaiTranslationWarnings({
        title: 'สวัสดีชาวโลก',
        description: 'คำอธิบายภาษาไทย',
        bodyHtml: longThaiBody,
        counterpartTitle: 'Hello world',
      }),
    ).toEqual([])
  })

  it('warns when the Thai description and excerpt are both missing', () => {
    const warnings = thaiTranslationWarnings({
      title: 'สวัสดีชาวโลก',
      description: '   ',
      bodyHtml: longThaiBody,
      excerpt: null,
      counterpartTitle: 'Hello world',
    })

    expect(warnings.map((warning) => warning.id)).toEqual(['thai-description'])
  })

  it('accepts an automatic excerpt in place of a description', () => {
    const warnings = thaiTranslationWarnings({
      title: 'สวัสดีชาวโลก',
      description: '',
      bodyHtml: longThaiBody,
      excerpt: 'ข้อความเปิดบทความ',
      counterpartTitle: 'Hello world',
    })

    expect(warnings).toEqual([])
  })

  it('waits for the excerpt preview before warning about a missing description', () => {
    const warnings = thaiTranslationWarnings({
      title: 'สวัสดีชาวโลก',
      description: '',
      bodyHtml: longThaiBody,
      excerptPending: true,
      counterpartTitle: 'Hello world',
    })

    expect(warnings).toEqual([])
  })

  it('warns when the Thai title is identical to the English title', () => {
    const warnings = thaiTranslationWarnings({
      title: 'Hello, World!',
      description: 'คำอธิบายภาษาไทย',
      bodyHtml: longThaiBody,
      counterpartTitle: 'hello world',
    })

    expect(warnings.map((warning) => warning.id)).toEqual(['thai-title-duplicate'])
  })

  it('warns below the character threshold and clears at the threshold', () => {
    const short = thaiTranslationWarnings({
      title: 'สวัสดีชาวโลก',
      description: 'คำอธิบายภาษาไทย',
      bodyHtml: '<p>สั้นเกินไป</p>',
      counterpartTitle: 'Hello world',
    })
    expect(short.map((warning) => warning.id)).toEqual(['thai-body-short'])
    expect(short[0].desc).toContain(String(THAI_MIN_BODY_CHARACTERS))

    const exact = 'ก'.repeat(THAI_MIN_BODY_CHARACTERS)
    const atThreshold = thaiTranslationWarnings({
      title: 'สวัสดีชาวโลก',
      description: 'คำอธิบายภาษาไทย',
      bodyHtml: `<p>${exact}</p>`,
      counterpartTitle: 'Hello world',
    })
    expect(atThreshold).toEqual([])
  })

  it('describes the shared series order instead of inventing a per-variant mismatch', () => {
    expect(seriesOrderNote(3)).toBe('Series order 3 is shared by every language variant.')
    expect(seriesOrderNote(null)).toContain('No series order assigned')
  })
})
