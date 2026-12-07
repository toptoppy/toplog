'use client'

import React, { useState } from 'react'
import { History, RotateCcw, Clock, FileText, Eye, Code } from 'lucide-react'
import { PostRevision } from '@/lib/types'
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
  revisions: PostRevision[]
  selectedRevision: PostRevision | null
  setSelectedRevision: (rev: PostRevision) => void
  restoringRevision: boolean
  onRestore: () => void
}

export default function PostRevisionsModal({
  isOpen,
  onClose,
  activeLang,
  loadingRevisions,
  revisions,
  selectedRevision,
  setSelectedRevision,
  restoringRevision,
  onRestore,
}: PostRevisionsModalProps) {
  const [previewTab, setPreviewTab] = useState<'preview' | 'code'>('preview')
  const thai = isThaiLanguage(activeLang)
  const revisionLengthLabel = (revision: PostRevision) =>
    thai
      ? `${thaiBodyCharacterCount(revision.contentHtml).toLocaleString()} characters`
      : `${revision.wordCount.toLocaleString()} words`

  if (!isOpen) return null

  return (
    <Dialog isOpen={isOpen} onOpenChange={(open) => !open && onClose()} purpose="info" width={896}>
      <DialogHeader
        title="Version History"
        subtitle="Inspect snapshots and roll back variant content with 1 click."
        onOpenChange={onClose}
        startContent={
          <div className="p-1.5 rounded-inner bg-neutral-900 text-white shadow-astryx-low">
            <History className="h-4 w-4" />
          </div>
        }
        endContent={<Badge label={activeLang.toUpperCase()} variant="gray" />}
      />

      {/* 2-Column Body */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Panel: Snapshot Timeline */}
        <div className="w-80 border-r border-neutral-200 flex flex-col bg-neutral-50/40">
          <div className="p-3 border-b border-neutral-200/80 flex items-center justify-between bg-white text-xs font-semibold text-neutral-600">
            <span>Saved Snapshots ({revisions.length})</span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {loadingRevisions ? (
              <div className="py-16 text-center text-xs font-mono text-neutral-400 flex flex-col items-center gap-2">
                <Spinner size="sm" label="Loading snapshots..." />
                <span>Loading snapshots...</span>
              </div>
            ) : revisions.length === 0 ? (
              <div className="py-16 px-4 text-center text-xs text-neutral-500">
                No historical snapshots recorded yet for this language variant.
              </div>
            ) : (
              revisions.map((rev, idx) => {
                const isSelected = selectedRevision?.id === rev.id
                return (
                  <div
                    key={rev.id}
                    onClick={() => setSelectedRevision(rev)}
                    className={`cursor-pointer rounded-element border p-3 transition text-left ${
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
                        {revisionLengthLabel(rev)}
                      </span>
                      <span className="text-neutral-300">·</span>
                      <span className={`font-mono uppercase font-semibold ${
                        rev.status === 'PUBLISHED' ? 'text-emerald-600' : 'text-neutral-500'
                      }`}>
                        {rev.status}
                      </span>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Right Panel: Snapshot Inspector & Content Preview */}
        <div className="flex-1 flex flex-col bg-white overflow-hidden">
          {selectedRevision ? (
            <>
              {/* Snapshot Header Bar */}
              <div className="px-6 py-3 border-b border-neutral-200 flex items-center justify-between bg-white shrink-0">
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
                </SegmentedControl>
              </div>

              {/* Snapshot Content Viewer */}
              <div className="flex-1 overflow-y-auto p-6 bg-neutral-50/30">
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

                {previewTab === 'preview' ? (
                  <div className="rounded-element border border-neutral-200/80 bg-white p-6 shadow-astryx-low">
                    <div
                      className="prose prose-zinc max-w-none text-neutral-900 text-sm leading-relaxed"
                      dangerouslySetInnerHTML={{
                        __html: selectedRevision.contentHtml || '<p class="text-neutral-400 italic">Snapshot body is empty.</p>',
                      }}
                    />
                  </div>
                ) : (
                  <div className="rounded-element border border-neutral-800 bg-neutral-950 p-4 text-emerald-400 font-mono text-xs overflow-x-auto shadow-inner">
                    <pre className="whitespace-pre-wrap break-all font-mono">
                      {selectedRevision.contentHtml || '<!-- Empty snapshot HTML -->'}
                    </pre>
                  </div>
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
      <div className="px-6 py-3.5 border-t border-neutral-200/80 bg-neutral-50/70 flex items-center justify-between">
        <span className="text-xs font-mono text-neutral-500">
          {selectedRevision ? (
            <>
              Selected <span className="font-semibold text-neutral-800">Snapshot #{selectedRevision.id}</span> ({revisionLengthLabel(selectedRevision)})
            </>
          ) : (
            'Select a snapshot to restore'
          )}
        </span>
        <div className="flex items-center gap-2">
          <Button label="Cancel" variant="ghost" onClick={onClose} />
          <Button
            label={restoringRevision ? 'Restoring snapshot...' : 'Restore This Snapshot'}
            variant="primary"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            isDisabled={!selectedRevision || restoringRevision}
            onClick={onRestore}
          />
        </div>
      </div>
    </Dialog>
  )
}
