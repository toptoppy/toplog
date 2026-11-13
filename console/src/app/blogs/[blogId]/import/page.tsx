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
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <FileUp className="h-6 w-6 text-blue-600" />
          Content Importer
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Migrate your existing articles, static pages, and tags from WordPress or Markdown files into your blog.
        </p>
      </div>

      {error && (
        <Banner status="error" title={error} container="section" />
      )}

      {/* Format Selector Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* WordPress Card */}
        <button
          type="button"
          onClick={() => resetSelection('wordpress')}
          className={`flex items-start gap-4 p-5 rounded-2xl border text-left transition ${
            activeType === 'wordpress'
              ? 'border-blue-600 bg-blue-50/40 ring-2 ring-blue-600/20 shadow-sm'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div
            className={`p-3 rounded-xl ${
              activeType === 'wordpress'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <FileCode className="h-6 w-6" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">WordPress XML (.xml)</h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Import from a WordPress WXR export file including posts, pages, categories, tags, and formatting.
            </p>
          </div>
        </button>

        {/* Markdown Card */}
        <button
          type="button"
          onClick={() => resetSelection('markdown')}
          className={`flex items-start gap-4 p-5 rounded-2xl border text-left transition ${
            activeType === 'markdown'
              ? 'border-blue-600 bg-blue-50/40 ring-2 ring-blue-600/20 shadow-sm'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div
            className={`p-3 rounded-xl ${
              activeType === 'markdown'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <FileArchive className="h-6 w-6" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Markdown Bundle (.zip or .md)</h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Upload a single Markdown file or a ZIP of markdown files. YAML frontmatter is automatically parsed.
            </p>
          </div>
        </button>
      </div>

      {/* Upload Box */}
      <Card padding={6} className="space-y-5">
        <Banner
          status="info"
          title={
            activeType === 'wordpress'
              ? 'How to export from WordPress:'
              : 'Supported Markdown format:'
          }
          description={
            activeType === 'wordpress' ? (
              <p>
                In your WordPress Dashboard, go to <strong>Tools &gt; Export</strong>, select <strong>Posts</strong> or <strong>All Content</strong>, and click <strong>Download Export File</strong>. Upload that <code className="text-blue-700 bg-blue-50 px-1 py-0.5 rounded">.xml</code> file below.
              </p>
            ) : (
              <p>
                Standard Markdown with optional YAML frontmatter (<code className="text-blue-700 bg-blue-50 px-1 py-0.5 rounded">title:</code>, <code className="text-blue-700 bg-blue-50 px-1 py-0.5 rounded">slug:</code>, <code className="text-blue-700 bg-blue-50 px-1 py-0.5 rounded">tags: [...]</code>, <code className="text-blue-700 bg-blue-50 px-1 py-0.5 rounded">status: draft|published</code>).
              </p>
            )
          }
          container="card"
        />

        {/* Drag / File Selector */}
        <div
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition ${
            selectedFile
              ? 'border-blue-500 bg-blue-50/20'
              : 'border-slate-300 hover:border-blue-400 bg-slate-50/50'
          }`}
        >
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept={activeType === 'wordpress' ? '.xml' : '.zip,.md,.markdown'}
            onChange={handleFileChange}
          />

          <UploadCloud className="mx-auto h-10 w-10 text-slate-400 mb-2" />
          {selectedFile ? (
            <div>
              <p className="text-sm font-semibold text-slate-800">{selectedFile.name}</p>
              <p className="text-xs text-slate-400 mt-0.5">
                {(selectedFile.size / 1024).toFixed(1)} KB • Click to change file
              </p>
            </div>
          ) : (
            <div>
              <p className="text-sm font-semibold text-slate-700">
                Click to browse or drop your {activeType === 'wordpress' ? 'WordPress .xml' : 'Markdown .zip / .md'} file here
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {activeType === 'wordpress' ? 'Supports WordPress WXR format' : 'Supports .zip archives or individual .md files'}
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            label={importing ? 'Importing Content...' : 'Start Import'}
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
              <h3 className="text-base font-bold text-slate-900">Export Blog Archive</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Download a complete .zip archive containing all your posts (as Markdown with YAML frontmatter), tags, comments, and subscribers.
              </p>
            </div>
          </div>
          <Button
            label={exporting ? 'Exporting...' : 'Download Archive (.zip)'}
            variant="primary"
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
