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
    <section className="rounded-container border border-neutral-200/90 bg-white p-4 shadow-astryx-low">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-2.5">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-700">
            Thai translation checklist
          </h2>
          <p className="mt-0.5 text-[11px] text-neutral-500">
            Advisory only — publishing is never blocked. Review these before the Thai variant goes live.
          </p>
        </div>
        <Badge label={`${passed}/${items.length} ready`} variant={passed === items.length ? 'success' : 'warning'} />
      </div>

      <ul className="mt-2.5 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-2 py-0.5">
            {item.passed ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <span className="text-[11px] font-medium text-neutral-800">{item.label}</span>
              <p className="text-[10px] leading-snug text-neutral-500">{item.hint}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
