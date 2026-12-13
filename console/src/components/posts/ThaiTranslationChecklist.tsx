'use client'

import React from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { Badge } from '@astryxdesign/core/Badge'
import {
  THAI_MIN_BODY_CHARACTERS,
  isThaiLanguage,
  seriesOrderNote,
  thaiBodyCharacterCount,
  titlesMatch,
} from '@/lib/thai-publishing'

interface ThaiTranslationChecklistProps {
  languageCode: string
  title: string
  slug: string
  description: string
  bodyHtml: string
  tagCount: number
  seriesOrder?: number | null
  counterpartTitle?: string | null
}

interface ChecklistItem {
  id: string
  label: string
  hint: string
  passed: boolean
}

/**
 * Static, read-only checklist shown while a Thai variant is open. It stores
 * nothing; each row reflects the current editor state so the writer can see
 * what still needs a Thai pass before publishing.
 */
export default function ThaiTranslationChecklist({
  languageCode,
  title,
  slug,
  description,
  bodyHtml,
  tagCount,
  seriesOrder,
  counterpartTitle,
}: ThaiTranslationChecklistProps) {
  const characters = thaiBodyCharacterCount(bodyHtml)
  const sameTitle = Boolean(counterpartTitle?.trim()) && titlesMatch(title, counterpartTitle)
  const items: ChecklistItem[] = [
    {
      id: 'title',
      label: 'Title translated',
      hint: sameTitle ? 'Matches the English title after normalization — confirm it is translated.' : 'Thai title is set.',
      passed: Boolean(title.trim()) && !sameTitle,
    },
    {
      id: 'slug',
      label: 'Slug set',
      hint: slug.trim() ? `/${slug}` : 'Add a URL slug for the Thai variant.',
      passed: Boolean(slug.trim()),
    },
    {
      id: 'description',
      label: 'Description',
      hint: description.trim()
        ? `${description.trim().length} characters — used for the meta description, excerpt and OG text.`
        : 'Add a Thai description; otherwise the opening paragraph becomes the excerpt.',
      passed: Boolean(description.trim()),
    },
    {
      id: 'content',
      label: 'Body copy',
      hint: `${characters} characters (word count is not estimated for Thai; review threshold ${THAI_MIN_BODY_CHARACTERS}).`,
      passed: characters >= THAI_MIN_BODY_CHARACTERS,
    },
    {
      id: 'language',
      label: 'Language code',
      hint: isThaiLanguage(languageCode) ? `Variant language: ${languageCode}` : `Expected th, found ${languageCode}.`,
      passed: isThaiLanguage(languageCode),
    },
    {
      id: 'tags',
      label: 'Tags reviewed',
      hint: tagCount > 0
        ? `${tagCount} shared tag${tagCount === 1 ? '' : 's'} — confirm they fit the Thai post.`
        : 'No tags on this post (tags are shared across variants).',
      passed: tagCount > 0,
    },
    {
      id: 'series',
      label: 'Series and order',
      hint: seriesOrderNote(seriesOrder),
      passed: true,
    },
    {
      id: 'og',
      label: 'OG text',
      hint: 'OG title and description come from the Thai title and description above.',
      passed: Boolean(title.trim()) && Boolean(description.trim()),
    },
  ]

  const passed = items.filter((item) => item.passed).length

  return (
    <section className="rounded-container border border-console-line bg-console-panel p-4 shadow-astryx-low">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-console-line pb-3">
        <div>
          <h2 className="text-sm font-semibold text-console-ink">
            Thai translation checklist
          </h2>
          <p className="mt-1 text-sm text-console-muted">
            Advisory only — publishing is never blocked. Review these before the Thai variant goes live.
          </p>
        </div>
        <Badge label={`${passed}/${items.length} ready`} variant={passed === items.length ? 'success' : 'warning'} />
      </div>

      <ul className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-2 py-1">
            {item.passed ? (
              <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-1 h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <span className="text-sm font-medium text-console-ink">{item.label}</span>
              <p className="text-sm leading-snug text-console-muted">{item.hint}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
