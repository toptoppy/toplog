'use client'

import React, { useRef, useState } from 'react'
import { History, RotateCcw, Clock, FileText, Eye, Code } from 'lucide-react'
import type { PostRevision, StudioDraftContent } from '@/lib/types'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Spinner } from '@astryxdesign/core/Spinner'
import { isThaiLanguage, thaiBodyCharacterCount } from '@/lib/thai-publishing'

interface PostRevisionsModalProps {
  isOpen: boolean
  onClose: () => void
  activeLang: string
  loadingRevisions: boolean
  loadError: string
  onRetry: () => void
  revisions: PostRevision[]
  selectedRevision: PostRevision | null
  currentDraft: StudioDraftContent
  setSelectedRevision: (rev: PostRevision) => void
  restoringRevision: boolean
  onRestore: () => void
}

export default function PostRevisionsModal({
  isOpen,
  onClose,
  activeLang,
  loadingRevisions,
  loadError,
  onRetry,
  revisions,
  selectedRevision,
  currentDraft,
  setSelectedRevision,
  restoringRevision,
  onRestore,
}: PostRevisionsModalProps) {
  const [previewTab, setPreviewTab] = useState<'preview' | 'code' | 'compare'>('preview')
  const snapshotRegionRef = useRef<HTMLDivElement>(null)
  const thai = isThaiLanguage(activeLang)
  const revisionLengthLabel = (revision: PostRevision) =>
    thai
      ? `${thaiBodyCharacterCount(revision.contentHtml).toLocaleString()} characters`
      : `${revision.wordCount.toLocaleString()} words`
  const retryHistory = () => {
    onRetry()
    snapshotRegionRef.current?.focus()
  }

  if (!isOpen) return null

  return (
    <Dialog isOpen={isOpen} onOpenChange={(open) => !open && onClose()} purpose="info" width={896}>
      <DialogHeader
        title="Version History"
        subtitle="Inspect saved snapshots and restore one into your private draft."
        onOpenChange={onClose}
        startContent={
          <div className="p-1.5 rounded-inner bg-neutral-900 text-white shadow-astryx-low">
            <History className="h-4 w-4" />
          </div>
        }
        endContent={<Badge label={activeLang.toUpperCase()} variant="gray" />}
      />

      {/* 2-Column Body */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto sm:flex-row sm:overflow-hidden">
        {/* Left Panel: Snapshot Timeline */}
        <div className="flex max-h-[35dvh] w-full shrink-0 flex-col border-b border-neutral-200 bg-neutral-50/40 sm:max-h-none sm:w-80 sm:border-b-0 sm:border-r">
          <div className="p-3 border-b border-neutral-200/80 flex items-center justify-between bg-white text-xs font-semibold text-neutral-600">
            <span>Saved Snapshots ({revisions.length})</span>
          </div>

          <div
            ref={snapshotRegionRef}
            role="region"
            aria-label="Saved snapshots"
            tabIndex={-1}
            className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3"
          >
            {loadingRevisions ? (
              <div role="status" className="py-16 text-center text-xs font-mono text-neutral-400 flex flex-col items-center gap-2">
                <Spinner size="sm" label="Loading snapshots..." />
                <span>Loading snapshots...</span>
              </div>
            ) : loadError ? (
              <div className="space-y-2 p-2 text-sm text-console-ink">
                <p role="alert" className="break-words">Could not load snapshots. {loadError}</p>
                <Button label="Retry" variant="secondary" size="sm" onClick={retryHistory} />
              </div>
            ) : revisions.length === 0 ? (
              <div className="py-16 px-4 text-center text-xs text-neutral-500">
                No historical snapshots recorded yet for this language variant.
              </div>
            ) : (
              revisions.map((rev, idx) => {
                const isSelected = selectedRevision?.id === rev.id
                return (
                  <button
                    type="button"
                    key={rev.id}
                    onClick={() => setSelectedRevision(rev)}
                    aria-pressed={isSelected}
                    className={`block w-full cursor-pointer rounded-element border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-console-accent ${
                      isSelected
                        ? 'border-neutral-900 bg-white shadow-astryx-low ring-1 ring-neutral-900/10'
                        : 'border-neutral-200/80 bg-white hover:border-neutral-300 hover:bg-neutral-50/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-neutral-900 text-xs truncate max-w-[170px]">
                        {rev.title || 'Untitled Snapshot'}
                      </span>
                      <Badge label={`#${rev.id}`} variant="gray" />
                    </div>

                    <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-neutral-500">
                      <Clock className="h-3 w-3 text-neutral-400 shrink-0" />
                      <span className="font-mono text-[10px] text-neutral-500 truncate">
                        {new Date(rev.createdAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 mt-2 pt-2 border-t border-neutral-100 text-[10px]">
                      <span className="font-mono text-neutral-500">
                        {rev.studioContent ? 'Private draft · ' : ''}{revisionLengthLabel(rev)}
                      </span>
                      <span className="text-neutral-300">·</span>
                      <span className={`font-mono uppercase font-semibold ${
                        rev.status === 'PUBLISHED' ? 'text-emerald-600' : 'text-neutral-500'
                      }`}>
                        {rev.status}
                      </span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Right Panel: Snapshot Inspector & Content Preview */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-white">
          {selectedRevision && !loadingRevisions && !loadError ? (
            <>
              {/* Snapshot Header Bar */}
              <div className="flex shrink-0 flex-col gap-3 border-b border-neutral-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div>
                  <h4 className="text-sm font-semibold text-neutral-900 truncate max-w-md">
                    {selectedRevision.title || 'Untitled Snapshot'}
                  </h4>
                  <p className="text-[11px] font-mono text-neutral-400 truncate mt-0.5">
                    Slug: /{selectedRevision.slug} · Saved on {new Date(selectedRevision.createdAt).toLocaleString()}
                  </p>
                </div>

                {/* Preview Mode Switcher */}
                <SegmentedControl
                  label="Snapshot view mode"
                  size="sm"
                  value={previewTab}
                  onChange={(v) => setPreviewTab(v as typeof previewTab)}
                >
                  <SegmentedControlItem value="preview" label="Preview" icon={<Eye className="h-3 w-3" />} />
                  <SegmentedControlItem value="code" label="HTML" icon={<Code className="h-3 w-3" />} />
                  <SegmentedControlItem value="compare" label="Compare draft" />
                </SegmentedControl>
              </div>

              {/* Snapshot Content Viewer */}
              <div className="min-h-0 flex-1 overflow-y-auto bg-neutral-50/30 p-4 sm:p-6">
                {previewTab === 'compare' ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <RevisionContent
                      label={`Snapshot #${selectedRevision.id}`}
                      title={selectedRevision.studioContent?.title ?? selectedRevision.title}
                      slug={selectedRevision.studioContent?.slug ?? selectedRevision.slug}
                      subtitle={selectedRevision.studioContent?.subtitle ?? selectedRevision.subtitle ?? ''}
                      description={selectedRevision.studioContent?.description ?? selectedRevision.description}
                      html={selectedRevision.studioContent?.contentHtml ?? selectedRevision.contentHtml}
                      languageCode={activeLang}
                    />
                    <RevisionContent
                      label="Current draft"
                      title={currentDraft.title}
                      slug={currentDraft.slug}
                      subtitle={currentDraft.subtitle ?? ''}
                      description={currentDraft.description}
                      html={currentDraft.contentHtml}
                      languageCode={activeLang}
                    />
                  </div>
                ) : (
                  <>
                {selectedRevision.description && (
                  <div className="mb-4 rounded-element bg-white border border-neutral-200/80 p-3 shadow-astryx-low">
                    <span className="text-[10px] font-mono uppercase font-bold text-neutral-400 tracking-wider">
                      Excerpt / Meta Description:
                    </span>
                    <p className="text-xs text-neutral-700 mt-1 italic leading-relaxed">
                      {selectedRevision.description}
                    </p>
                  </div>
                )}

                {(selectedRevision.studioContent?.subtitle ?? selectedRevision.subtitle) && (
                  <p lang={activeLang} className="mb-3 text-sm font-medium text-neutral-700">
                    {selectedRevision.studioContent?.subtitle ?? selectedRevision.subtitle}
                  </p>
                )}

                {previewTab === 'preview' ? (
                  <div className="rounded-element border border-neutral-200/80 bg-white p-6 shadow-astryx-low">
                    <RevisionHtmlPreview
                      label={`Snapshot #${selectedRevision.id}`}
                      html={selectedRevision.contentHtml}
                    />
                  </div>
                ) : (
                  <div className="rounded-element border border-neutral-800 bg-neutral-950 p-4 text-emerald-400 font-mono text-xs overflow-x-auto shadow-inner">
                    <pre className="whitespace-pre-wrap break-all font-mono">
                      {selectedRevision.contentHtml || '<!-- Empty snapshot HTML -->'}
                    </pre>
                  </div>
                )}
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-neutral-400">
              <FileText className="h-8 w-8 text-neutral-300 mb-2" />
              <p className="text-xs font-medium text-neutral-500">No snapshot selected</p>
              <p className="text-[11px] text-neutral-400 mt-1">Select a snapshot on the left to preview its content and changes.</p>
            </div>
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex shrink-0 flex-col gap-3 border-t border-neutral-200/80 bg-neutral-50/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <span className="break-words text-xs font-mono text-neutral-500">
          {selectedRevision && !loadingRevisions && !loadError ? (
            <>
              Selected <span className="font-semibold text-neutral-800">Snapshot #{selectedRevision.id}</span> ({revisionLengthLabel(selectedRevision)})
            </>
          ) : (
            'Select a snapshot to restore'
          )}
        </span>
        <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center">
          <Button label="Cancel" variant="ghost" onClick={onClose} />
          <Button
            label={restoringRevision ? 'Restoring snapshot...' : 'Restore This Snapshot'}
            variant="primary"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            isDisabled={!selectedRevision || loadingRevisions || Boolean(loadError) || restoringRevision}
            onClick={onRestore}
          />
        </div>
      </div>
    </Dialog>
  )
}

function RevisionContent({ label, title, slug, subtitle, description, html, languageCode }: {
  label: string
  title: string
  slug: string
  subtitle?: string | null
  description?: string | null
  html: string
  languageCode: string
}) {
  return (
    <section className="min-w-0 rounded-element border border-neutral-200 bg-white p-3" aria-label={label}>
      <h4 className="font-semibold">{label}</h4>
      <p lang={languageCode} className="mt-2 break-words font-medium">{title || 'Untitled story'}</p>
      {subtitle && <p lang={languageCode} className="mt-1 break-words text-sm text-neutral-600">{subtitle}</p>}
      <p className="break-all text-xs text-neutral-500">/{slug}</p>
      {description && <p className="mt-2 text-sm text-neutral-600">{description}</p>}
      <div className="mt-3">
        <RevisionHtmlPreview label={label} html={html} languageCode={languageCode} />
      </div>
    </section>
  )
}

function RevisionHtmlPreview({ label, html, languageCode = 'en' }: {
  label: string
  html: string
  languageCode?: string
}) {
  const escapedLanguageCode = languageCode.replace(/[&"<>]/g, character => ({
    '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;',
  })[character]!)
  const srcDoc = `<!doctype html>
<html lang="${escapedLanguageCode}">
<head>
  <meta charset="utf-8">
  <meta name="referrer" content="no-referrer">
  <style>
    body { color: #18181b; font: 14px/1.6 system-ui, sans-serif; overflow-wrap: anywhere; }
    img, video, iframe { max-width: 100%; }
    pre { overflow-x: auto; white-space: pre-wrap; }
    table { border-collapse: collapse; max-width: 100%; }
    td, th { border: 1px solid #d4d4d8; padding: 0.35rem 0.5rem; }
  </style>
</head>
<body>${html || '<p>Content is empty.</p>'}</body>
</html>`

  return (
    <iframe
      title={`${label} content preview`}
      sandbox=""
      referrerPolicy="no-referrer"
      srcDoc={srcDoc}
      className="block min-h-64 w-full border-0 bg-white"
    />
  )
}
