'use client'

import React, { useState, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { api } from '@/lib/api'
import { ImportResult } from '@/lib/types'
import {
  FileUp,
  FileCode,
  CheckCircle2,
  ArrowRight,
  UploadCloud,
  FileArchive,
  FileDown,
} from 'lucide-react'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'

const formats = [
  { id: 'wordpress', label: 'WordPress', description: 'Import posts, pages, and tags from a WordPress .xml export.', icon: FileCode },
  { id: 'markdown', label: 'Markdown', description: 'Import a .md file or a .zip of Markdown files with optional frontmatter.', icon: FileArchive },
] as const

export default function ImportPage() {
  const params = useParams()
  const router = useRouter()
  const blogId = Number(params.blogId)

  const [activeType, setActiveType] = useState<'wordpress' | 'markdown'>('wordpress')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [importing, setImporting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [error, setError] = useState('')

  const handleExport = async () => {
    setExporting(true)
    setError('')
    try {
      await api.exportArchive(blogId, `blog-${blogId}`)
    } catch (err: any) {
      setError(err.message || 'Export failed')
    } finally {
      setExporting(false)
    }
  }

  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setSelectedFile(file)
      setError('')
      setResult(null)
    }
  }

  const handleStartImport = async () => {
    if (!selectedFile) {
      setError('Please select a file to import')
      return
    }

    setImporting(true)
    setError('')
    setResult(null)

    try {
      let res: ImportResult
      if (activeType === 'wordpress') {
        res = await api.importer.wordpress(blogId, selectedFile)
      } else {
        res = await api.importer.markdown(blogId, selectedFile)
      }

      setResult(res)
      if (!res.success && res.errors.length > 0) {
        setError(res.errors[0])
      }
    } catch (err: any) {
      setError(err.message || 'Import failed. Please check file format.')
    } finally {
      setImporting(false)
    }
  }

  const resetSelection = (type: 'wordpress' | 'markdown') => {
    setActiveType(type)
    setSelectedFile(null)
    setResult(null)
    setError('')
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  return (
    <div className="w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8">
      <div>
        <h1 className="text-2xl font-semibold text-console-ink">Import content</h1>
        <p className="mt-1 text-sm text-console-muted">
          Bring content into this blog from WordPress or Markdown.
        </p>
      </div>

      {error && (
        <Banner status="error" title={error} container="section" />
      )}

      <div role="group" aria-label="Import format" className="grid gap-4 sm:grid-cols-2">
        {formats.map(({ id, label, description, icon: Icon }) => {
          const selected = activeType === id
          return (
            <button
              key={id}
              type="button"
              aria-pressed={selected}
              disabled={importing}
              onClick={() => { if (!selected) resetSelection(id) }}
              className={`flex items-start gap-3 rounded-container border p-4 text-left transition-colors disabled:opacity-60 ${
                selected
                  ? 'border-console-accent bg-console-selection'
                  : 'border-console-line bg-console-panel hover:bg-console-selection'
              }`}
            >
              <Icon className={`mt-1 size-4 shrink-0 ${selected ? 'text-console-accent' : 'text-console-muted'}`} strokeWidth={1.5} aria-hidden="true" />
              <span>
                <span className="block font-semibold text-console-ink">{label}</span>
                <span className="mt-1 block text-sm leading-relaxed text-console-muted">{description}</span>
              </span>
            </button>
          )
        })}
      </div>

      {/* Upload Box */}
      <Card padding={6} className="space-y-5">
        <Banner
          status="info"
          title={
            activeType === 'wordpress'
              ? 'Export from WordPress'
              : 'Markdown frontmatter'
          }
          description={
            activeType === 'wordpress' ? (
              <p>
                In WordPress, go to <strong>Tools → Export</strong>, choose <strong>Posts</strong> or <strong>All content</strong>, and download the export file.
              </p>
            ) : (
              <p>
                You can include <code>title</code>, <code>slug</code>, <code>tags</code>, and <code>status</code> (<code>draft</code> or <code>published</code>) in optional YAML frontmatter.
              </p>
            )
          }
          container="card"
        />

        <input
          type="file"
          ref={fileInputRef}
          hidden
          accept={activeType === 'wordpress' ? '.xml' : '.zip,.md,.markdown'}
          onChange={handleFileChange}
        />
        <button
          type="button"
          disabled={importing}
          onClick={() => fileInputRef.current?.click()}
          className={`w-full rounded-container border border-dashed px-4 py-6 text-center transition-colors disabled:opacity-60 ${
            selectedFile
              ? 'border-console-accent bg-console-selection'
              : 'border-[color:var(--console-control-border)] bg-console-paper hover:bg-console-selection'
          }`}
        >
          <UploadCloud className="mx-auto mb-2 size-6 text-console-muted" strokeWidth={1.5} aria-hidden="true" />
          <span className="block break-all text-sm font-semibold text-console-ink">
            {selectedFile ? selectedFile.name : 'Choose a file'}
          </span>
          <span className="mt-1 block text-sm text-console-muted">
            {selectedFile
              ? `${(selectedFile.size / 1024).toFixed(1)} KB · Choose a different file`
              : activeType === 'wordpress' ? 'WordPress export (.xml)' : 'Markdown file or archive (.md, .markdown, .zip)'}
          </span>
        </button>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            label={importing ? 'Importing…' : 'Start import'}
            variant="primary"
            isLoading={importing}
            isDisabled={!selectedFile || importing}
            icon={importing ? undefined : <FileUp className="h-4 w-4" />}
            onClick={handleStartImport}
          />
        </div>
      </Card>

      {/* Export Blog Archive Section */}
      <Card padding={6}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2.5 rounded-xl bg-slate-100 text-slate-700 shrink-0">
              <FileDown className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-semibold text-console-ink">Export blog archive</h2>
              <p className="mt-1 text-sm text-console-muted">
                Download posts as Markdown, along with tags, comments, and subscribers.
              </p>
            </div>
          </div>
          <Button
            label={exporting ? 'Exporting…' : 'Download archive (.zip)'}
            variant="secondary"
            isLoading={exporting}
            isDisabled={exporting}
            icon={exporting ? undefined : <FileDown className="h-4 w-4" />}
            onClick={handleExport}
          />
        </div>
      </Card>

      {/* Result Card */}
      {result && (
        <Card padding={6} className="space-y-4">
          <div className="flex items-center gap-2 text-emerald-700">
            <CheckCircle2 className="h-5 w-5" />
            <h3 className="text-base font-bold text-slate-900">Import Complete!</h3>
          </div>

          <p className="text-xs text-slate-500">{result.message}</p>

          <div className="grid grid-cols-3 gap-4 pt-2">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center">
              <span className="block text-2xl font-extrabold text-slate-900">
                {result.importedPostsCount}
              </span>
              <span className="text-xs font-semibold uppercase text-slate-500">Posts</span>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center">
              <span className="block text-2xl font-extrabold text-slate-900">
                {result.importedPagesCount}
              </span>
              <span className="text-xs font-semibold uppercase text-slate-500">Pages</span>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center">
              <span className="block text-2xl font-extrabold text-slate-900">
                {result.importedTagsCount}
              </span>
              <span className="text-xs font-semibold uppercase text-slate-500">Tags</span>
            </div>
          </div>

          {result.errors.length > 0 && (
            <Banner
              status="warning"
              title="Warnings / Skipped:"
              description={
                <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                  {result.errors.map((e, idx) => (
                    <li key={idx}>{e}</li>
                  ))}
                </ul>
              }
              container="card"
            />
          )}

          <div className="pt-2 flex justify-end">
            <Button
              label="View Imported Posts"
              variant="primary"
              href={`/blogs/${blogId}/posts`}
              as={Link}
              icon={<ArrowRight className="h-3.5 w-3.5" />}
            />
          </div>
        </Card>
      )}
    </div>
  )
}
