/**
 * Thai publishing helpers for the console.
 *
 * Thai does not separate words with spaces, so the editor's whitespace-based
 * word count (and the reading time derived from it) collapses a whole Thai
 * article to a single "word". These helpers give Thai variants a character
 * count and advisory translation checks instead, without changing the API.
 */

/** Advisory review threshold: ~100 Thai words, well below a typical note. */
export const THAI_MIN_BODY_CHARACTERS = 500

const primarySubtag = (languageCode: string | null | undefined): string =>
  (languageCode ?? '').trim().toLowerCase().split(/[-_]/)[0]

export function isThaiLanguage(languageCode: string | null | undefined): boolean {
  return primarySubtag(languageCode) === 'th'
}

const blockTags = /<(script|style|template)[^>]*>[\s\S]*?<\/\1>/gi
const htmlTags = /<[^>]*>/g
const entities: Array<[RegExp, string]> = [
  [/&nbsp;/gi, ' '],
  [/&amp;/gi, '&'],
  [/&lt;/gi, '<'],
  [/&gt;/gi, '>'],
  [/&quot;/gi, '"'],
  [/&#0*39;|&apos;/gi, "'"],
]

/** Plain visible text from article HTML, without scripts, styles or tags. */
export function plainTextFromHtml(html: string): string {
  let text = html.replace(blockTags, ' ').replace(htmlTags, ' ')
  for (const [pattern, replacement] of entities) text = text.replace(pattern, replacement)
  return text.replace(/\s+/g, ' ').trim()
}

/** Non-whitespace character count; the useful length signal for Thai. */
export function countCharacters(text: string): number {
  return text.replace(/[\s\u200B\uFEFF]+/g, '').length
}

export function thaiBodyCharacterCount(html: string): number {
  return countCharacters(plainTextFromHtml(html))
}

export interface WritingMetrics {
  words: number
  minutes: number
  characters: number
}

/**
 * The one label used by the editor header, split reference and TipTap footer.
 * English keeps the existing words/minutes wording; Thai reports characters
 * and explicitly says reading time is not estimated.
 */
export function writingMetricsLabel(
  languageCode: string | null | undefined,
  metrics: WritingMetrics,
  short = false,
): string {
  if (isThaiLanguage(languageCode)) {
    return short
      ? `${metrics.characters} chars · reading time n/a`
      : `${metrics.characters} characters · reading time n/a`
  }
  return short
    ? `${metrics.words} words · ${metrics.minutes} min`
    : `${metrics.words} words · ${metrics.minutes} min read`
}

export type TranslationWarningSeverity = 'warning' | 'info'

export interface TranslationWarning {
  id: string
  label: string
  desc: string
  severity: TranslationWarningSeverity
}

export interface ThaiTranslationInput {
  title: string
  description: string
  bodyHtml: string
  excerpt?: string | null
  excerptPending?: boolean
  counterpartTitle?: string | null
}

const titleNoise = /[^\p{L}\p{M}\p{N}]+/gu

function normalizedTitle(value: string | null | undefined): string {
  return (value ?? '').normalize('NFKC').toLowerCase().replace(titleNoise, ' ').trim()
}

export function titlesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = normalizedTitle(a)
  return Boolean(left) && left === normalizedTitle(b)
}

/**
 * Advisory, non-blocking checks for an active Thai variant that has a
 * counterpart. Series order is intentionally not compared: it lives on the
 * post row (V12) and is shared by every language variant.
 */
export function thaiTranslationWarnings(input: ThaiTranslationInput): TranslationWarning[] {
  const warnings: TranslationWarning[] = []

  if (!input.excerptPending && !input.description.trim() && !input.excerpt?.trim()) {
    warnings.push({
      id: 'thai-description',
      label: 'Thai description or excerpt',
      desc: 'Add a Thai meta description or an opening paragraph the excerpt can use.',
      severity: 'warning',
    })
  }

  if (input.counterpartTitle?.trim() && titlesMatch(input.title, input.counterpartTitle)) {
    warnings.push({
      id: 'thai-title-duplicate',
      label: 'Thai title differs from English',
      desc: 'The Thai title matches the English title after normalization. Confirm it is translated.',
      severity: 'warning',
    })
  }

  const characters = thaiBodyCharacterCount(input.bodyHtml)
  if (characters < THAI_MIN_BODY_CHARACTERS) {
    warnings.push({
      id: 'thai-body-short',
      label: 'Thai body length',
      desc: `${characters} characters — under the ${THAI_MIN_BODY_CHARACTERS}-character review threshold. Thai has no word spaces, so word count is not a reliable check.`,
      severity: 'warning',
    })
  }

  return warnings
}

export function seriesOrderNote(seriesOrder: number | null | undefined): string {
  return seriesOrder == null
    ? 'No series order assigned; the Thai variant inherits the post’s series.'
    : `Series order ${seriesOrder} is shared by every language variant.`
}
