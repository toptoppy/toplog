'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { TextArea } from '@astryxdesign/core/TextArea'
import { TextInput } from '@astryxdesign/core/TextInput'
import type { Tag } from '@/lib/types'

function toLocalDateTime(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function fromLocalDateTime(value: string) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const normalized = new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
  return normalized === value ? date : null
}

function isValidCoverImageSource(source: string) {
  const value = source.trim()
  if (!value) return true
  if (value.startsWith('/uploads/')) {
    try {
      const url = new URL(value, 'https://toplog.invalid')
      return url.origin === 'https://toplog.invalid' && url.pathname.startsWith('/uploads/') &&
        !value.includes('\\')
    } catch {
      return false
    }
  }

  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') &&
      Boolean(url.hostname) && !url.username && !url.password
  } catch {
    return false
  }
}

export default function PublishStoryDialog({
  title, slug, suggestedSlug, language, featuredImageUrl, tags, tagOptions, selectedTagIds, tagError,
  description, scheduledAt, busy, updating, error, onSlugChange, onDescriptionChange, onTagIdsChange,
  onFeaturedImageUrlChange, onPreview, onSharePreview, onSettings, onSchedule, onConfirm, onClose,
}: {
  title: string
  slug: string
  suggestedSlug: string
  language: string
  featuredImageUrl?: string
  tags?: string[]
  tagOptions?: Tag[]
  selectedTagIds?: number[]
  tagError?: string
  description?: string
  scheduledAt?: string | null
  busy: boolean
  updating: boolean
  error?: string
  onSlugChange: (slug: string) => void
  onDescriptionChange?: (description: string) => void
  onTagIdsChange?: (tagIds: number[]) => void
  onFeaturedImageUrlChange?: (url: string) => void
  onPreview: () => void
  onSharePreview?: () => void
  onSettings?: () => void
  onSchedule?: (scheduledAt: string) => void
  onConfirm: () => void
  onClose: () => void
}) {
  const invalidSlug = slug.trim().length > 0 && !/^[^\s/?#\\%]{1,255}$/.test(slug.trim())
  const formRef = useRef<HTMLFormElement>(null)
  const slugRef = useRef<HTMLInputElement>(null)
  const scheduleRef = useRef<HTMLInputElement>(null)
  const coverRef = useRef<HTMLInputElement>(null)
  const slugErrorId = useId()
  const scheduleInputId = useId()
  const scheduleErrorId = useId()
  const coverErrorId = useId()
  const [scheduleDateTime, setScheduleDateTime] = useState(() => toLocalDateTime(scheduledAt))
  const [scheduleError, setScheduleError] = useState('')
  const [coverError, setCoverError] = useState('')
  const [scheduleTimeZone, setScheduleTimeZone] = useState('')
  const slugError = invalidSlug ? 'Use one URL segment without spaces, slashes, or URL escape characters.' :
    error?.startsWith('This URL') ? error : undefined
  const selectedIds = new Set(selectedTagIds ?? [])

  useEffect(() => {
    setScheduleTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone)
  }, [])

  const canSubmit = () => {
    if (busy || !title.trim()) return false
    if (slugError) {
      slugRef.current?.focus()
      return false
    }
    if (!isValidCoverImageSource(featuredImageUrl ?? '')) {
      setCoverError('Use an uploaded image or an HTTP(S) image URL.')
      coverRef.current?.focus()
      return false
    }
    setCoverError('')
    return formRef.current?.reportValidity() ?? false
  }

  const scheduleStory = () => {
    if (!canSubmit()) return
    if (!scheduleDateTime) {
      setScheduleError('Choose a future date and time.')
      scheduleRef.current?.focus()
      return
    }
    const date = fromLocalDateTime(scheduleDateTime)
    if (!date) {
      setScheduleError('That local time does not exist because clocks move forward. Choose another time.')
      scheduleRef.current?.focus()
      return
    }
    if (date.getTime() <= Date.now()) {
      setScheduleError('Choose a future date and time.')
      scheduleRef.current?.focus()
      return
    }
    setScheduleError('')
    onSchedule?.(date.toISOString())
  }

  return (
    <Dialog isOpen onOpenChange={open => { if (!open && !busy) onClose() }} purpose="form" width={512}>
      <DialogHeader
        title={updating ? 'Review published update' : 'Review before publishing'}
        subtitle={updating ? 'The live story stays as it is until you confirm.' : 'Check how this story will appear when it goes live.'}
        onOpenChange={busy ? undefined : onClose}
      />
      <form ref={formRef} className="mt-4 max-h-[72vh] space-y-4 overflow-y-auto overscroll-contain pr-1"
        onSubmit={event => event.preventDefault()}>
        <div className="rounded-element border border-console-line p-4">
          <p lang={language} className="break-words text-lg font-semibold text-console-ink">{title.trim() || 'Untitled story'}</p>
          <p className="mt-1 min-w-0 text-sm text-console-muted [overflow-wrap:anywhere]">
            {language.toUpperCase()} · {tags?.length ? tags.join(', ') : 'No tags'}
          </p>
          {featuredImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={featuredImageUrl} alt="Post cover" className="mt-3 h-28 w-full rounded-inner object-cover" />
          )}
        </div>
        <TextInput
          ref={slugRef}
          label="URL slug"
          width="100%"
          isDisabled={busy}
          value={slug}
          placeholder={suggestedSlug || 'Generated when you publish'}
          status={slugError ? { type: 'error' } : undefined}
          aria-invalid={slugError ? true : undefined}
          aria-describedby={slugError ? slugErrorId : undefined}
          onChange={onSlugChange}
        />
        {slugError && <p id={slugErrorId} role="alert" className="text-sm">{slugError}</p>}
        {onDescriptionChange && (
          <TextArea
            label="SEO description and excerpt"
            isDisabled={busy}
            rows={3}
            value={description ?? ''}
            onChange={onDescriptionChange}
            placeholder="A short, factual summary for search and sharing."
          />
        )}
        {tagOptions && onTagIdsChange && (
          <fieldset className="space-y-2 rounded-element border border-console-line p-3">
            <legend className="px-1 text-sm font-medium text-console-ink">Tags</legend>
            {tagOptions.length > 0 ? (
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {tagOptions.map(tag => (
                  <li key={tag.id}>
                    <label className="flex min-h-11 items-center gap-2 rounded-inner border border-console-line px-3 py-2 text-sm text-console-ink">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(tag.id)}
                        disabled={busy}
                        onChange={event => {
                          const nextIds = new Set(selectedIds)
                          if (event.target.checked) nextIds.add(tag.id)
                          else nextIds.delete(tag.id)
                          onTagIdsChange(Array.from(nextIds))
                        }}
                      />
                      <span className="min-w-0 [overflow-wrap:anywhere]">{tag.name}</span>
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-console-muted">No tags are available for this blog.</p>
            )}
            {tagError && <p role="status" className="text-sm text-console-muted">{tagError}</p>}
          </fieldset>
        )}
        {onFeaturedImageUrlChange && (
          <TextInput
            ref={coverRef}
            type="text"
            inputMode="url"
            label="Featured cover image URL"
            width="100%"
            isDisabled={busy}
            value={featuredImageUrl ?? ''}
            aria-invalid={coverError ? true : undefined}
            aria-describedby={coverError ? coverErrorId : undefined}
            onChange={value => {
              setCoverError('')
              onFeaturedImageUrlChange(value)
            }}
            placeholder="https://…"
          />
        )}
        {coverError && <p id={coverErrorId} role="alert" className="text-sm">{coverError}</p>}
        {onSchedule && !updating && (
          <fieldset className="space-y-2 rounded-element border border-console-line p-3">
            <legend className="px-1 text-sm font-medium text-console-ink">Schedule publication</legend>
            <label htmlFor={scheduleInputId} className="block text-sm text-console-ink">Date and time</label>
            <input
              ref={scheduleRef}
              id={scheduleInputId}
              type="datetime-local"
              value={scheduleDateTime}
              disabled={busy}
              aria-invalid={scheduleError ? true : undefined}
              aria-describedby={scheduleError ? scheduleErrorId : undefined}
              onChange={event => { setScheduleDateTime(event.target.value); setScheduleError('') }}
              className="w-full rounded-element border border-console-line bg-console-panel px-3 py-2 text-sm text-console-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-console-focus"
            />
            <p className="text-sm text-console-muted">
              Scheduled times use your device’s local time zone{scheduleTimeZone ? ` (${scheduleTimeZone})` : ''}.
            </p>
            {scheduleError && <p id={scheduleErrorId} role="alert" className="text-sm">{scheduleError}</p>}
            <Button
              label={scheduledAt ? 'Reschedule story' : 'Schedule story'}
              variant="secondary"
              type="button"
              isDisabled={busy || !title.trim()}
              onClick={scheduleStory}
            />
          </fieldset>
        )}
        {!title.trim() && <p className="text-sm text-console-muted">Add a title before publishing.</p>}
        {error && error !== slugError && <p role="alert" className="text-sm">{error}</p>}
        <div className="flex flex-wrap justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <Button label="Preview article" type="button" variant="ghost" isDisabled={busy} onClick={onPreview} />
            {onSharePreview && <Button label="Preview sharing" type="button" variant="ghost" isDisabled={busy} onClick={onSharePreview} />}
            {onSettings && <Button label="Post settings" type="button" variant="ghost" isDisabled={busy} onClick={onSettings} />}
          </div>
          <Button
            label={updating ? 'Update published story' : 'Publish story'}
            variant="primary"
            type="button"
            isDisabled={busy || !title.trim()}
            onClick={() => { if (canSubmit()) onConfirm() }}
          />
        </div>
      </form>
    </Dialog>
  )
}
