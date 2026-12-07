'use client'

import React from 'react'
import { CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import type { PostContentPreviewState } from '@/lib/usePostContentPreview'

interface PublishChecklistProps {
  title: string
  slug: string
  wordCount: number
  description?: string
  preview: PostContentPreviewState
  featuredImageUrl?: string
  onOpenSettings: () => void
}

export default function PublishChecklistPopover({
  title,
  slug,
  wordCount,
  description,
  preview,
  featuredImageUrl,
  onOpenSettings,
}: PublishChecklistProps) {
  const analysis = preview.status === 'ready' ? preview.data : null
  const manual = Boolean(description?.trim())
  const hasExcerpt = manual || Boolean(analysis?.excerpt)
  const pendingLabel = preview.status === 'unavailable' ? 'Could not check this draft' : 'Checking the draft…'
  const checks = [
    {
      id: 'title',
      label: 'Compelling title',
      desc: title.trim().length >= 5 ? 'Title is set and descriptive' : 'Add a title at least 5 characters long',
      passed: title.trim().length >= 5,
      required: true,
    },
    {
      id: 'slug',
      label: 'Clean URL slug',
      desc: slug.trim().length > 0 ? `slug: /${slug}` : 'Provide a URL slug for web access',
      passed: slug.trim().length > 0,
      required: true,
    },
    {
      id: 'content',
      label: 'Article body copy',
      desc: wordCount >= 30 ? `${wordCount} words written` : 'Recommended minimum 30 words for quality reading',
      passed: wordCount >= 30,
      required: true,
    },
    {
      id: 'description',
      label: 'Meta description & excerpt',
      desc: manual ? 'Using your manual description' : hasExcerpt ? 'Using an excerpt from the article' :
        analysis ? 'Add an opening paragraph or a manual excerpt' : pendingLabel,
      passed: hasExcerpt,
      warning: Boolean(analysis && !hasExcerpt),
      action: analysis && !hasExcerpt ? onOpenSettings : undefined,
      actionLabel: 'Add excerpt',
      required: false,
    },
    {
      id: 'heading',
      label: 'Article headings',
      desc: analysis?.hasTitleHeading ? 'The body has an H1 or an opening heading that repeats the title.' :
        analysis ? 'No repeat of the article title' : pendingLabel,
      passed: analysis?.hasTitleHeading === false,
      warning: analysis?.hasTitleHeading === true,
      required: false,
    },
    {
      id: 'image',
      label: 'Featured cover image',
      desc: featuredImageUrl ? 'Cover image attached' : 'Add a hero image for social cards and previews',
      passed: Boolean(featuredImageUrl),
      action: onOpenSettings,
      actionLabel: 'Upload cover',
      required: false,
    },
  ]

  const passedCount = checks.filter((c) => c.passed).length
  const totalCount = checks.length
  const allRequiredPassed = checks.filter((c) => c.required).every((c) => c.passed)
  const summaryVariant = allRequiredPassed
    ? passedCount === totalCount
      ? 'success'
      : 'info'
    : 'warning'

  return (
    <Card padding={4} className="w-80">
      <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
        <span className="text-xs font-semibold text-zinc-900">Pre-Flight Checklist</span>
        <Badge label={`${passedCount}/${totalCount} passed`} variant={summaryVariant} />
      </div>

      <div className="mt-3 space-y-2.5">
        {checks.map((chk) => (
          <div
            key={chk.id}
            className="flex items-start justify-between gap-2.5 rounded-lg p-1.5 hover:bg-zinc-50 transition"
          >
            <div className="flex items-start gap-2 min-w-0">
              {chk.passed ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <AlertCircle
                  className={`h-4 w-4 shrink-0 mt-0.5 ${
                    chk.required || chk.warning ? 'text-amber-500' : 'text-zinc-400'
                  }`}
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-zinc-800">{chk.label}</span>
                  {chk.required ? (
                    <span className="text-[10px] text-red-500 font-mono">*</span>
                  ) : (
                    <span className="text-[9px] text-zinc-400 uppercase font-mono">optional</span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500 leading-tight">{chk.desc}</p>
              </div>
            </div>

            {chk.action && !chk.passed && (
              <Button
                label={chk.actionLabel}
                variant="ghost"
                size="sm"
                icon={<ArrowRight className="h-3 w-3" />}
                onClick={chk.action}
              />
            )}
          </div>
        ))}
      </div>

      <div className="mt-3 pt-3 border-t border-zinc-100 flex items-center justify-between text-[11px] text-zinc-400 font-mono">
        <span>{allRequiredPassed ? 'Ready to publish' : 'Required fields missing'}</span>
      </div>
    </Card>
  )
}
