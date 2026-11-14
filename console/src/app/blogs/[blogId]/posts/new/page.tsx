'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { api } from '@/lib/api'
import { Blog, PostStatus } from '@/lib/types'
import { SUPPORTED_LANGUAGES } from '@/lib/constants'
import TipTapEditor from '@/components/editor/TipTapEditor'
import { ChevronLeft, Save, Send, Star } from 'lucide-react'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'

export default function NewPostPage() {
  const params = useParams()
  const blogId = Number(params.blogId)
  const router = useRouter()

  const [blog, setBlog] = useState<Blog | null>(null)
  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [languageCode, setLanguageCode] = useState('en')
  const [description, setDescription] = useState('')
  const [contentHtml, setContentHtml] = useState('')
  const [contentJson, setContentJson] = useState('{}')
  const [isFeatured, setIsFeatured] = useState(false)
  const [isPage, setIsPage] = useState(false)
  const [featuredImageUrl, setFeaturedImageUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [wordCount, setWordCount] = useState(0)
  const [readingMinutes, setReadingMinutes] = useState(1)
  const [hasRestoredDraft, setHasRestoredDraft] = useState(false)

  // Restore Draft from Local Storage on Mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`toplog_new_draft_${blogId}`)
      if (raw) {
        const d = JSON.parse(raw)
        if (d.title || d.contentHtml) {
          setTitle(d.title || '')
          setSlug(d.slug || '')
          setDescription(d.description || '')
          setContentHtml(d.contentHtml || '')
          setContentJson(d.contentJson || '{}')
          setHasRestoredDraft(true)
        }
      }
    } catch {}
  }, [blogId])

  // Auto-Save Draft to Local Storage (debounced)
  useEffect(() => {
    if (!title && !contentHtml) return
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          `toplog_new_draft_${blogId}`,
          JSON.stringify({ title, slug, description, contentHtml, contentJson })
        )
      } catch {}
    }, 1500)
    return () => clearTimeout(timer)
  }, [blogId, title, slug, description, contentHtml, contentJson])

  const discardRestoredDraft = () => {
    try {
      localStorage.removeItem(`toplog_new_draft_${blogId}`)
    } catch {}
    setTitle('')
    setSlug('')
    setDescription('')
    setContentHtml('')
    setContentJson('{}')
    setHasRestoredDraft(false)
  }

  // Keyboard Shortcuts: Cmd+S / Ctrl+S to save draft
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && !e.shiftKey) {
        e.preventDefault()
        handleSave('DRAFT')
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [blogId, title, slug, languageCode, description, contentHtml, contentJson, isFeatured, isPage, featuredImageUrl])

  useEffect(() => {
    api.blogs.get(blogId).then((b) => {
      setBlog(b)
      setLanguageCode(b.defaultLanguage)
    })
  }, [blogId])

  const handleTitleChange = (val: string) => {
    setTitle(val)
    if (!slug) {
      setSlug(
        val
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
      )
    }
  }

  const handleSave = async (status: PostStatus) => {
    if (!title.trim()) {
      setError('Title is required')
      return
    }
    if (!slug.trim()) {
      setError('Slug is required')
      return
    }

    setError('')
    setSaving(true)

    try {
      const created = await api.posts.create(blogId, {
        title,
        slug,
        languageCode,
        description,
        contentHtml,
        contentJson,
        isFeatured,
        isPage,
        featuredImageUrl: featuredImageUrl || undefined,
        status,
      })
      try {
        localStorage.removeItem(`toplog_new_draft_${blogId}`)
      } catch {}
      router.push(`/blogs/${blogId}/posts/${created.id}`)
    } catch (err: any) {
      setError(err.message || 'Failed to save post')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="w-full p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Header Bar - Astryx Action Toolbar */}
      <Card padding={4} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Button
          label="Back to Posts"
          href={`/blogs/${blogId}/posts`}
          as={Link}
          variant="ghost"
          size="sm"
          icon={<ChevronLeft className="h-4 w-4" />}
        />

        <div className="flex items-center gap-3">
          {wordCount > 0 && (
            <span className="hidden sm:inline-flex items-center font-mono text-[11px] text-zinc-400">
              {wordCount} words · {readingMinutes} min read
            </span>
          )}
          <Button
            label="Save Draft"
            onClick={() => handleSave('DRAFT')}
            variant="secondary"
            size="sm"
            isLoading={saving}
            isDisabled={saving}
            icon={saving ? undefined : <Save className="h-3.5 w-3.5" />}
          />
          <Button
            label="Publish Post"
            onClick={() => handleSave('PUBLISHED')}
            variant="primary"
            size="sm"
            isLoading={saving}
            isDisabled={saving}
            icon={saving ? undefined : <Send className="h-3.5 w-3.5" />}
          />
        </div>
      </Card>

      {hasRestoredDraft && (
        <Banner
          status="warning"
          title="Restored unsaved draft from local storage."
          container="section"
          endContent={(
            <Button
              label="Discard Draft"
              onClick={discardRestoredDraft}
              variant="ghost"
              size="sm"
            />
          )}
        />
      )}

      {error && (
        <Banner status="error" title={error} container="section" />
      )}

      {/* Unified Editor Card - Aligned Side to Side */}
      <Card padding={0} className="w-full overflow-hidden">
        {/* Title Input */}
        <div className="p-6 border-b border-zinc-100">
          <input
            type="text"
            placeholder="Post Title..."
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            className="w-full bg-transparent text-2xl lg:text-3xl font-bold tracking-tight text-zinc-900 placeholder:text-zinc-300 focus:outline-none"
          />

          {/* Slug & Metadata Row */}
          <div className="flex flex-wrap items-center gap-4 mt-4 pt-4 border-t border-zinc-100 text-xs">
            <div className="flex items-center gap-1.5 font-mono text-zinc-400">
              <span>Slug: /</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                placeholder="my-post-url"
                className="font-mono text-xs text-zinc-800 bg-transparent focus:outline-none focus:underline"
              />
            </div>

            <div className="flex items-center gap-1.5 font-mono text-zinc-500">
              <span className="text-xs">Language:</span>
              <SegmentedControl
                label="Post language"
                value={languageCode}
                onChange={setLanguageCode}
                size="sm"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <SegmentedControlItem
                    key={lang.code}
                    value={lang.code}
                    label={lang.code.toUpperCase()}
                    icon={<span>{lang.flag}</span>}
                  />
                ))}
              </SegmentedControl>
            </div>

            <div className="ml-auto">
              <CheckboxInput
                label="Featured Post"
                labelIcon={<Star className="h-3 w-3 text-amber-500" />}
                value={isFeatured}
                onChange={setIsFeatured}
                size="sm"
                htmlName="isFeatured"
              />
            </div>

            <CheckboxInput
              label="Static Page"
              value={isPage}
              onChange={setIsPage}
              size="sm"
              htmlName="isPage"
            />
          </div>
        </div>

        {/* TipTap Rich Text Editor embedded flush */}
        <TipTapEditor
          content={contentHtml}
          embedded={true}
          blogId={blogId}
          onWordCountChange={(words, minutes) => {
            setWordCount(words)
            setReadingMinutes(minutes)
          }}
          onChange={(html, json) => {
            setContentHtml(html)
            setContentJson(json)
          }}
        />
      </Card>
    </div>
  )
}
