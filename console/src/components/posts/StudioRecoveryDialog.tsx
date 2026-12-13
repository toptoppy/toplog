'use client'

import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import type { StudioDraftContent, UpdatePostBaseInput } from '@/lib/types'

type DraftVersion = Pick<StudioDraftContent, 'title' | 'slug' | 'contentHtml' | 'scheduledAt' | 'publishedAt'> & {
  description?: string | null
}

function describeArticle(html: string) {
  const template = document.createElement('template')
  template.innerHTML = html
  const text = Array.from(template.content.children, node => node.textContent?.trim()).filter(Boolean).join('\n\n')
  const blocks = Array.from(template.content.querySelectorAll('*'), node => {
    const tag = node.tagName.toLowerCase()
    if (tag === 'img') {
      const alt = node.getAttribute('alt')
      return `Image · ${node.getAttribute('src') || 'No URL'} · ${alt === '' ? 'Decorative' : alt ?? 'No alt text'}`
    }
    const attributes = Array.from(node.attributes, attribute => `${attribute.name}: ${attribute.value}`).join(' · ')
    return attributes ? `${tag} · ${attributes}` : tag
  })
  return { text, blocks }
}

function displayDate(value?: string | null) {
  return value ? new Date(value).toLocaleString() : 'None'
}

export default function StudioRecoveryDialog({
  browserDraft, savedDraft, browserSettings, savedSettings, languageCode, keepAsNew, onKeep, onUseSaved, onClose,
}: {
  browserDraft: DraftVersion
  savedDraft: DraftVersion
  browserSettings?: UpdatePostBaseInput
  savedSettings?: UpdatePostBaseInput
  languageCode: string
  keepAsNew?: boolean
  onKeep: () => void
  onUseSaved: () => void
  onClose: () => void
}) {
  const browserArticle = describeArticle(browserDraft.contentHtml)
  const savedArticle = describeArticle(savedDraft.contentHtml)
  const changes = [
    ['Title', browserDraft.title, savedDraft.title],
    ['URL slug', browserDraft.slug, savedDraft.slug],
    ['SEO description', browserDraft.description, savedDraft.description],
    ['Scheduled time', displayDate(browserDraft.scheduledAt), displayDate(savedDraft.scheduledAt)],
    ['Publication time', displayDate(browserDraft.publishedAt), displayDate(savedDraft.publishedAt)],
    ['Cover', browserSettings?.featuredImageUrl, savedSettings?.featuredImageUrl],
    ['Canonical URL', browserSettings?.canonicalUrl, savedSettings?.canonicalUrl],
    ['Featured', browserSettings?.isFeatured ? 'Yes' : 'No', savedSettings?.isFeatured ? 'Yes' : 'No'],
    ['Standalone page', browserSettings?.isPage ? 'Yes' : 'No', savedSettings?.isPage ? 'Yes' : 'No'],
    ['Series URL', browserSettings?.seriesSlug, savedSettings?.seriesSlug],
    ['Series title', browserSettings?.seriesTitle, savedSettings?.seriesTitle],
    ['Series order', browserSettings?.seriesOrder, savedSettings?.seriesOrder],
    ['Tags', browserSettings?.tagIds?.join(', '), savedSettings?.tagIds?.join(', ')],
  ].filter(([, local, saved]) => (local ?? '') !== (saved ?? ''))
  const changedBlocks = Array.from({ length: Math.max(browserArticle.blocks.length, savedArticle.blocks.length) },
    (_, index) => [browserArticle.blocks[index], savedArticle.blocks[index]] as const)
    .filter(([local, saved]) => local !== saved)

  return (
    <Dialog isOpen onOpenChange={open => { if (!open) onClose() }} purpose="form" width={720}>
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col gap-2 overflow-y-auto" onKeyDownCapture={event => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }}>
        <div className="shrink-0"><DialogHeader title="Review recovered edits" onOpenChange={onClose} /></div>
        <p className="shrink-0 text-sm text-console-muted">Scroll to compare. The live story will stay unchanged.</p>
        <section tabIndex={0} aria-label="Draft differences"
          className="min-h-24 flex-1 space-y-3 overflow-y-auto overscroll-contain rounded-element border border-console-line p-3">
          {changes.map(([label, local, saved]) => (
            <Comparison key={label} label={String(label)} local={local} saved={saved} languageCode={languageCode} />
          ))}
          {browserArticle.text !== savedArticle.text && (
            <Comparison label="Article text" local={browserArticle.text} saved={savedArticle.text} languageCode={languageCode} />
          )}
          {changedBlocks.length > 0 && (
            <details open>
              <summary className="cursor-pointer font-medium">Formatting, images and blocks ({changedBlocks.length})</summary>
              <div className="mt-2 space-y-3">
                {changedBlocks.map(([local, saved], index) => (
                  <Comparison key={index} label={`Change ${index + 1}`} local={local} saved={saved} languageCode={languageCode} />
                ))}
              </div>
            </details>
          )}
          {!changes.length && browserArticle.text === savedArticle.text && !changedBlocks.length && (
            <p className="text-sm text-console-muted">No visible content differences. The saved version has a newer revision.</p>
          )}
        </section>
        <p className="shrink-0 text-sm text-console-muted">
          {keepAsNew ? 'Keep your edits in a new draft, or discard them and open the saved story.'
            : 'Keeping your edits replaces the saved draft. Choosing the saved version discards your edits.'}
        </p>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          <Button label="Cancel" variant="ghost" onClick={onClose} />
          <Button label="Use saved version" variant="secondary" onClick={onUseSaved} />
          <Button label={keepAsNew ? 'Save edits as new draft' : 'Keep my edits as draft'} variant="primary" onClick={onKeep} />
        </div>
      </div>
    </Dialog>
  )
}

function Comparison({ label, local, saved, languageCode }: {
  label: string
  local?: string | number | null
  saved?: string | number | null
  languageCode: string
}) {
  return (
    <div className="rounded-inner border border-console-line p-2 text-sm">
      <h3 className="font-medium">{label}</h3>
      <dl className="mt-1 grid gap-2 sm:grid-cols-2">
        {([['Your edits', local], ['Saved version', saved]] as const).map(([name, value]) => (
          <div key={name} className="min-w-0">
            <dt className="text-console-muted">{name}</dt>
            <dd lang={languageCode} className="whitespace-pre-wrap break-words">{value || value === 0 ? value : 'None'}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
