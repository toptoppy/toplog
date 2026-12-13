'use client'

import { useEffect, useState, useRef } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { api } from '@/lib/api'
import { publicBlogUrl } from '@/lib/public-blog-url'
import { Blog, PostListItem } from '@/lib/types'
import { getLanguageOption, SUPPORTED_LANGUAGES } from '@/lib/constants'
import { isThaiLanguage, thaiBodyCharacterCount } from '@/lib/thai-publishing'
import BulkActionsBar from '@/components/posts/BulkActionsBar'
import ScheduledSlugConflictNotice from '@/components/posts/ScheduledSlugConflictNotice'
import { findScheduledSlugConflicts } from '@/lib/scheduled-slug-conflicts'
import {
  Plus,
  Trash2,
  Edit3,
  ExternalLink,
  FileText,
  Star,
  Clock,
  CheckCircle2,
  Copy,
  Languages,
} from 'lucide-react'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { IconButton } from '@astryxdesign/core/IconButton'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Spinner } from '@astryxdesign/core/Spinner'
import { TextInput } from '@astryxdesign/core/TextInput'

export default function PostsListPage() {
  const params = useParams()
  const blogId = Number(params.blogId)
  const [blog, setBlog] = useState<Blog | null>(null)
  const [posts, setPosts] = useState<PostListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [translationFilter, setTranslationFilter] = useState<
    'ALL' | 'COMPLETE' | 'MISSING_TH' | 'MISSING_EN'
  >('ALL')
  const [publicUrl, setPublicUrl] = useState('')
  const [runningScheduler, setRunningScheduler] = useState(false)
  const [schedulerMessage, setSchedulerMessage] = useState<string | null>(null)

  // Bulk Selection State
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [isBatchProcessing, setIsBatchProcessing] = useState(false)
  const [batchMessage, setBatchMessage] = useState<string | null>(null)
  const [batchResult, setBatchResult] = useState<{ title: string; status: 'success' | 'warning' } | null>(null)
  const [lastSelectedIndex, setLastSelectedIndex] = useState<number | null>(null)
  const selectAllCheckboxRef = useRef<HTMLInputElement>(null)

  const fetchPosts = async () => {
    try {
      const [b, p] = await Promise.all([
        api.blogs.get(blogId),
        api.posts.list(blogId),
      ])
      setBlog(b)
      setPosts(p)

      setPublicUrl(publicBlogUrl(b, window.location))
    } catch (err) {
      console.error('Failed to load posts', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchPosts()
  }, [blogId])

  const handleDelete = async (postId: number, title: string) => {
    if (!confirm(`Are you sure you want to delete "${title || 'Untitled'}"?`)) return

    try {
      await api.posts.delete(blogId, postId)
      setPosts((prev) => prev.filter((p) => p.id !== postId))
    } catch (err: any) {
      alert(err.message || 'Failed to delete post')
    }
  }

  const filteredPosts = posts.filter((p) => {
    const vars = p.variants && p.variants.length > 0 ? p.variants : (p.variant ? [p.variant] : [])
    const matchesSearch =
      (p.variant?.title || '').toLowerCase().includes(search.toLowerCase()) ||
      (p.variant?.slug || '').toLowerCase().includes(search.toLowerCase()) ||
      vars.some(
        (v) =>
          v.title.toLowerCase().includes(search.toLowerCase()) ||
          v.slug.toLowerCase().includes(search.toLowerCase())
      )

    const matchesStatus =
      statusFilter === 'ALL' ||
      p.variant?.status === statusFilter ||
      vars.some((v) => v.status === statusFilter)

    let matchesTranslation = true
    if (translationFilter === 'COMPLETE') {
      matchesTranslation = vars.some((v) => v.languageCode === 'en') && vars.some((v) => v.languageCode === 'th')
    } else if (translationFilter === 'MISSING_TH') {
      matchesTranslation = !vars.some((v) => v.languageCode === 'th')
    } else if (translationFilter === 'MISSING_EN') {
      matchesTranslation = !vars.some((v) => v.languageCode === 'en')
    }

    return matchesSearch && matchesStatus && matchesTranslation
  })

  // Esc key clears selection
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedIds.length > 0) {
        setSelectedIds([])
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selectedIds])

  // Indeterminate state for Select All checkbox
  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      const isIndeterminate =
        selectedIds.length > 0 && selectedIds.length < filteredPosts.length
      selectAllCheckboxRef.current.indeterminate = isIndeterminate
    }
  }, [selectedIds, filteredPosts])

  const handleToggleSelectAll = () => {
    if (selectedIds.length === filteredPosts.length && filteredPosts.length > 0) {
      setSelectedIds([])
    } else {
      setSelectedIds(filteredPosts.map((p) => p.id))
    }
  }

  const handleToggleSelectOne = (
    id: number,
    index: number,
    e: React.MouseEvent<HTMLInputElement>
  ) => {
    if (e.shiftKey && lastSelectedIndex !== null) {
      const start = Math.min(lastSelectedIndex, index)
      const end = Math.max(lastSelectedIndex, index)
      const rangeIds = filteredPosts.slice(start, end + 1).map((p) => p.id)
      setSelectedIds((prev) => Array.from(new Set([...prev, ...rangeIds])))
    } else {
      setSelectedIds((prev) =>
        prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      )
    }
    setLastSelectedIndex(index)
  }

  const handleBulkDelete = async () => {
    if (
      !confirm(
        `Are you sure you want to delete ${selectedIds.length} posts? This cannot be undone.`
      )
    )
      return
    setIsBatchProcessing(true)
    setBatchMessage(`Deleting ${selectedIds.length} posts...`)
    try {
      await Promise.allSettled(
        selectedIds.map((id) => api.posts.delete(blogId, id))
      )
      setSelectedIds([])
      await fetchPosts()
    } catch (err: any) {
      alert(err.message || 'Bulk delete failed')
    } finally {
      setIsBatchProcessing(false)
      setBatchMessage(null)
    }
  }

  const handleBulkStatusChange = async (status: 'PUBLISHED' | 'DRAFT') => {
    setIsBatchProcessing(true)
    setBatchMessage(`Setting ${selectedIds.length} posts to ${status}...`)
    setBatchResult(null)
    try {
      const targetPosts = posts.filter(p => selectedIds.includes(p.id))
      const outcomes = await Promise.allSettled(targetPosts.map(p => {
        if (!p.variant) return Promise.reject(new Error('No language variant is available.'))
        return api.posts.updateVariant(blogId, p.id, p.variant.languageCode, {
            title: p.variant.title,
            slug: p.variant.slug,
            description: p.variant.description || undefined,
            contentJson: p.variant.contentJson,
            contentHtml: p.variant.contentHtml,
            status,
          })
      }))
      const failures = outcomes.flatMap((outcome, index) => outcome.status === 'rejected'
        ? [{ id: targetPosts[index].id, title: targetPosts[index].variant?.title || 'Untitled post',
            reason: outcome.reason instanceof Error ? outcome.reason.message : 'The update failed.' }]
        : [])
      const succeeded = outcomes.length - failures.length
      setSelectedIds(failures.map(failure => failure.id))
      setBatchResult({
        status: failures.length ? 'warning' : 'success',
        title: failures.length
          ? `${status === 'PUBLISHED' ? 'Published' : 'Updated'} ${succeeded} of ${outcomes.length}. Failed: ${failures.map(({ title, reason }) => `${title}: ${reason}`).join(' · ')}`
          : `${status === 'PUBLISHED' ? 'Published' : 'Updated'} ${succeeded} ${succeeded === 1 ? 'post' : 'posts'}.`,
      })
      await fetchPosts()
    } catch (err: any) {
      alert(err.message || 'Bulk status update failed')
    } finally {
      setIsBatchProcessing(false)
      setBatchMessage(null)
    }
  }

  const handleBulkToggleFeatured = async (isFeatured: boolean) => {
    setIsBatchProcessing(true)
    setBatchMessage(
      `${isFeatured ? 'Featuring' : 'Unfeaturing'} ${selectedIds.length} posts...`
    )
    try {
      await Promise.allSettled(
        selectedIds.map((id) =>
          api.posts.updateBase(blogId, id, { isFeatured })
        )
      )
      setSelectedIds([])
      await fetchPosts()
    } catch (err: any) {
      alert(err.message || 'Bulk update failed')
    } finally {
      setIsBatchProcessing(false)
      setBatchMessage(null)
    }
  }

  const handleDuplicateOne = async (id: number, title: string) => {
    try {
      await api.posts.duplicate(blogId, id)
      await fetchPosts()
    } catch (err: any) {
      alert(err.message || `Failed to duplicate "${title}"`)
    }
  }

  const handleBulkDuplicate = async () => {
    setIsBatchProcessing(true)
    setBatchMessage(`Duplicating ${selectedIds.length} posts...`)
    try {
      await Promise.allSettled(
        selectedIds.map((id) => api.posts.duplicate(blogId, id))
      )
      setSelectedIds([])
      await fetchPosts()
    } catch (err: any) {
      alert(err.message || 'Bulk duplicate failed')
    } finally {
      setIsBatchProcessing(false)
      setBatchMessage(null)
    }
  }

  const handleBulkExport = () => {
    const selectedPosts = posts.filter((p) => selectedIds.includes(p.id))
    for (const post of selectedPosts) {
      if (!post.variant) continue
      const postTags = post.tags?.map((t) => `"${t.name}"`).join(', ') || ''
      const frontmatter = [
        '---',
        `title: "${(post.variant.title || '').replace(/"/g, '\\"')}"`,
        `slug: "${post.variant.slug || ''}"`,
        `language: "${post.variant.languageCode}"`,
        `status: "${post.variant.status}"`,
        `published_at: ${post.variant.publishedAt ? `"${post.variant.publishedAt}"` : 'null'}`,
        post.variant.description ? `description: "${post.variant.description.replace(/"/g, '\\"')}"` : null,
        post.featuredImageUrl ? `featured_image: "${post.featuredImageUrl}"` : null,
        `tags: [${postTags}]`,
        '---',
        '',
        post.variant.contentHtml || '',
      ]
        .filter((l) => l !== null)
        .join('\n')

      const blob = new Blob([frontmatter], { type: 'text/markdown;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${post.variant.slug || `post-${post.id}`}.md`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    }
  }

  if (loading || !blog) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Spinner size="lg" aria-label="Loading articles..." />
      </div>
    )
  }

  const counts = {
    ALL: posts.length,
    PUBLISHED: posts.filter((p) => {
      const vars = p.variants && p.variants.length > 0 ? p.variants : (p.variant ? [p.variant] : [])
      return vars.some((v) => v.status === 'PUBLISHED')
    }).length,
    SCHEDULED: posts.filter((p) => {
      const vars = p.variants && p.variants.length > 0 ? p.variants : (p.variant ? [p.variant] : [])
      return vars.some((v) => v.status === 'SCHEDULED')
    }).length,
    DRAFT: posts.filter((p) => {
      const vars = p.variants && p.variants.length > 0 ? p.variants : (p.variant ? [p.variant] : [])
      return vars.some((v) => v.status === 'DRAFT')
    }).length,
  }

  const translationStats = {
    total: posts.length,
    fullyTranslated: posts.filter((p) => {
      const vars = p.variants && p.variants.length > 0 ? p.variants : (p.variant ? [p.variant] : [])
      return vars.some((v) => v.languageCode === 'en') && vars.some((v) => v.languageCode === 'th')
    }).length,
    missingTh: posts.filter((p) => {
      const vars = p.variants && p.variants.length > 0 ? p.variants : (p.variant ? [p.variant] : [])
      return !vars.some((v) => v.languageCode === 'th')
    }).length,
    missingEn: posts.filter((p) => {
      const vars = p.variants && p.variants.length > 0 ? p.variants : (p.variant ? [p.variant] : [])
      return !vars.some((v) => v.languageCode === 'en')
    }).length,
  }

  const coveragePercent =
    translationStats.total > 0
      ? Math.round((translationStats.fullyTranslated / translationStats.total) * 100)
      : 100
  const scheduledSlugConflicts = findScheduledSlugConflicts(posts)

  return (
    <div className="w-full space-y-6 px-4 py-6 sm:px-8">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-zinc-200/80">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl font-semibold text-console-ink">Posts</h1>
            <Badge label={String(posts.length)} variant="neutral" />
          </div>
          <p className="text-sm text-console-muted">
            Write, localize, schedule, and publish articles across your publication.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {counts.SCHEDULED > 0 && (
            <Button
              label={runningScheduler ? 'Checking...' : 'Check Due Posts'}
              variant="secondary"
              size="sm"
              icon={runningScheduler ? undefined : <Clock className="h-3.5 w-3.5" />}
              isLoading={runningScheduler}
              isDisabled={runningScheduler}
              tooltip="Immediately check and publish any scheduled posts that have reached their target time"
              onClick={async () => {
                setRunningScheduler(true)
                setSchedulerMessage(null)
                try {
                  const res = await api.posts.runScheduler(blogId)
                  setSchedulerMessage(res.message)
                  await fetchPosts()
                } catch (err: any) {
                  setSchedulerMessage(err.message || 'Scheduler check failed')
                } finally {
                  setRunningScheduler(false)
                }
              }}
            />
          )}
          <Button
            label="New Post"
            variant="primary"
            size="sm"
            icon={<Plus className="h-4 w-4" />}
            href={`/blogs/${blogId}/posts/new`}
            as={Link}
          />
        </div>
      </div>

      {schedulerMessage && (
        <Banner
          status="info"
          title={schedulerMessage}
          container="section"
          isDismissable
          onDismiss={() => setSchedulerMessage(null)}
          dismissLabel="Dismiss scheduler message"
        />
      )}
      {batchResult && (
        <Banner
          status={batchResult.status}
          title={batchResult.title}
          container="section"
          isDismissable
          onDismiss={() => setBatchResult(null)}
          dismissLabel="Dismiss bulk update result"
        />
      )}
      <ScheduledSlugConflictNotice blogId={blogId} conflicts={scheduledSlugConflicts} />

      {/* Bilingual Translation Progress Widget */}
      <Card padding={4} className="flex flex-col justify-between gap-4 text-sm xl:flex-row xl:items-center">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-element bg-zinc-100 text-zinc-800 border border-zinc-200/80 shrink-0 shadow-astryx-low">
            <Languages className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-console-ink">English and Thai versions</span>
              <Badge label={`${coveragePercent}% Translated`} variant="info" />
            </div>
            <p className="mt-1 text-sm text-console-muted">
              {translationStats.fullyTranslated} of {translationStats.total} posts have both versions
            </p>
          </div>
        </div>

        {/* Translation Filter Pills */}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter posts by translation">
          <button
            type="button"
            onClick={() => setTranslationFilter('ALL')}
            aria-pressed={translationFilter === 'ALL'}
            className={`min-h-9 rounded-inner border border-console-line px-3 py-2 text-sm font-medium transition-colors ${
              translationFilter === 'ALL'
                ? 'bg-console-selection text-console-accent'
                : 'text-console-muted hover:bg-console-paper hover:text-console-ink'
            }`}
          >
            All ({translationStats.total})
          </button>
          <button
            type="button"
            onClick={() => setTranslationFilter('COMPLETE')}
            aria-pressed={translationFilter === 'COMPLETE'}
            className={`flex min-h-9 items-center gap-2 rounded-inner border border-console-line px-3 py-2 text-sm font-medium transition-colors ${
              translationFilter === 'COMPLETE'
                ? 'bg-console-selection text-console-accent'
                : 'text-console-muted hover:bg-console-paper hover:text-console-ink'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Complete ({translationStats.fullyTranslated})</span>
          </button>
          {translationStats.missingTh > 0 && (
            <button
              type="button"
              onClick={() => setTranslationFilter('MISSING_TH')}
              aria-pressed={translationFilter === 'MISSING_TH'}
              className={`min-h-9 rounded-inner border border-console-line px-3 py-2 text-sm font-medium transition-colors ${
                translationFilter === 'MISSING_TH'
                  ? 'bg-console-selection text-console-accent'
                  : 'text-console-muted hover:bg-console-paper hover:text-console-ink'
              }`}
            >
              <span>Needs Thai ({translationStats.missingTh})</span>
            </button>
          )}
          {translationStats.missingEn > 0 && (
            <button
              type="button"
              onClick={() => setTranslationFilter('MISSING_EN')}
              aria-pressed={translationFilter === 'MISSING_EN'}
              className={`min-h-9 rounded-inner border border-console-line px-3 py-2 text-sm font-medium transition-colors ${
                translationFilter === 'MISSING_EN'
                  ? 'bg-console-selection text-console-accent'
                  : 'text-console-muted hover:bg-console-paper hover:text-console-ink'
              }`}
            >
              <span>Needs English ({translationStats.missingEn})</span>
            </button>
          )}
        </div>
      </Card>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        {/* Search Input */}
        <div className="w-full sm:w-80">
          <TextInput
            type="text"
            label="Search posts"
            isLabelHidden
            value={search}
            onChange={setSearch}
            placeholder="Search by title or slug..."
            htmlName="postSearch"
            width="100%"
          />
        </div>

        {/* Status Filter */}
        <div className="max-w-full overflow-x-auto p-1">
          <SegmentedControl
            label="Filter posts by status"
            size="sm"
            value={statusFilter}
            onChange={(v) => setStatusFilter(v)}
          >
            {(['ALL', 'PUBLISHED', 'SCHEDULED', 'DRAFT'] as const).map((s) => (
              <SegmentedControlItem
                key={s}
                value={s}
                label={`${s === 'ALL' ? 'All statuses' : s[0] + s.slice(1).toLowerCase()} (${counts[s]})`}
              />
            ))}
          </SegmentedControl>
        </div>
      </div>

      {/* Posts Table */}
      <Card padding={0} className="overflow-hidden">
        {filteredPosts.length === 0 ? (
          <div className="p-12">
            <EmptyState
              icon={<FileText className="h-6 w-6 text-zinc-400" />}
              title={search || statusFilter !== 'ALL' || translationFilter !== 'ALL' ? 'No matching posts' : 'No posts yet'}
              description={
                search || statusFilter !== 'ALL' || translationFilter !== 'ALL'
                  ? 'Try a different search or change your filters.'
                  : 'Write your first post when you’re ready.'
              }
              actions={
                !search && statusFilter === 'ALL' && translationFilter === 'ALL' ? (
                  <Button
                    label="Write Post"
                    variant="primary"
                    size="sm"
                    icon={<Plus className="h-3.5 w-3.5" />}
                    href={`/blogs/${blogId}/posts/new`}
                    as={Link}
                  />
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-console-muted">
              <thead className="border-b border-console-line bg-console-paper text-sm font-medium text-console-ink">
                <tr>
                  <th className="w-10 px-4 py-3 text-center">
                    <input
                      type="checkbox"
                      ref={selectAllCheckboxRef}
                      checked={
                        filteredPosts.length > 0 &&
                        selectedIds.length === filteredPosts.length
                      }
                      onChange={handleToggleSelectAll}
                      className="h-3.5 w-3.5 rounded border-zinc-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      title={
                        selectedIds.length === filteredPosts.length
                          ? 'Deselect all'
                          : 'Select all visible posts'
                      }
                    />
                  </th>
                  <th className="px-4 py-3">Title & Slug</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Translations & Progress</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredPosts.map((p, index) => {
                  const isSelected = selectedIds.includes(p.id)
                  const title = p.variant?.title || 'Untitled'
                  const slug = p.variant?.slug || ''
                  const status = p.variant?.status || 'DRAFT'
                  const lang = p.variant?.languageCode || blog.defaultLanguage
                  const livePostUrl = publicUrl ? `${publicUrl}/${slug}` : null

                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-zinc-50/80 transition group ${
                        isSelected ? 'bg-blue-50/40 hover:bg-blue-50/60' : ''
                      }`}
                    >
                      <td className="w-10 px-4 py-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onClick={(e) => handleToggleSelectOne(p.id, index, e)}
                          onChange={() => {}} // Controlled by onClick to support Shift-click
                          className="h-3.5 w-3.5 rounded border-zinc-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          aria-label={`Select ${title}`}
                        />
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2.5">
                          {p.isFeatured && (
                            <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-500 shrink-0" />
                          )}
                          <div>
                            <Link
                              href={`/blogs/${blogId}/posts/${p.id}`}
                              className="font-medium text-zinc-900 hover:text-blue-600 text-sm transition"
                            >
                              {title}
                            </Link>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[11px] font-mono text-zinc-400">/{slug}</span>
                              <span className="text-zinc-300">&bull;</span>
                              <span className="text-[10px] font-mono text-zinc-500">
                                {p.variant && isThaiLanguage(p.variant.languageCode)
                                  ? `${thaiBodyCharacterCount(p.variant.contentHtml).toLocaleString()} characters · reading time n/a`
                                  : `${p.variant?.readingTimeMinutes || 1} min read (${p.variant?.wordCount || 0} words)`}
                              </span>
                            </div>
                            {p.tags && p.tags.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {p.tags.map((t) => {
                                  const tagColor = t.color || '#64748B'
                                  return (
                                    <span
                                      key={t.id}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-medium"
                                      style={{
                                        backgroundColor: `${tagColor}15`,
                                        color: tagColor,
                                        border: `1px solid ${tagColor}40`,
                                      }}
                                    >
                                      <span
                                        className="h-1 w-1 rounded-full"
                                        style={{ backgroundColor: tagColor }}
                                      />
                                      #{t.name}
                                    </span>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex flex-col items-start gap-1">
                          <Badge
                            label={status}
                            variant={
                              status === 'PUBLISHED'
                                ? 'success'
                                : status === 'SCHEDULED'
                                ? 'purple'
                                : 'neutral'
                            }
                            icon={
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  status === 'PUBLISHED'
                                    ? 'bg-emerald-500'
                                    : status === 'SCHEDULED'
                                    ? 'bg-purple-500'
                                    : 'bg-zinc-400'
                                }`}
                              />
                            }
                          />
                          {status === 'PUBLISHED' && p.variant?.publishedAt && (
                            <span className="text-[10px] font-mono text-zinc-400">
                              {new Date(p.variant.publishedAt).toLocaleDateString([], {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </span>
                          )}
                          {status === 'SCHEDULED' && p.variant?.scheduledAt && (
                            <span className="text-[10px] font-mono text-purple-600">
                              {new Date(p.variant.scheduledAt).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        {(() => {
                          const variants = p.variants && p.variants.length > 0 ? p.variants : (p.variant ? [p.variant] : [])
                          const enVariant = variants.find((v) => v.languageCode === 'en')
                          const thVariant = variants.find((v) => v.languageCode === 'th')
                          const translatedCount = (enVariant ? 1 : 0) + (thVariant ? 1 : 0)
                          const allPublished = enVariant?.status === 'PUBLISHED' && thVariant?.status === 'PUBLISHED'

                          return (
                            <div className="flex flex-col gap-1.5 min-w-[210px]">
                              {/* Language Variant Switcher Pills */}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {/* English Variant Pill */}
                                {enVariant ? (
                                  <Link
                                    href={`/blogs/${blogId}/posts/${p.id}?lang=en`}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-medium border transition ${
                                      enVariant.status === 'PUBLISHED'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                        : enVariant.status === 'SCHEDULED'
                                        ? 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100'
                                        : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                                    }`}
                                    title={`English: "${enVariant.title}" (${enVariant.status}) - Click to edit EN`}
                                  >
                                    <span>🇬🇧</span>
                                    <span className="font-semibold">EN:</span>
                                    <span className="capitalize">{enVariant.status.toLowerCase()}</span>
                                  </Link>
                                ) : (
                                  <Link
                                    href={`/blogs/${blogId}/posts/${p.id}?addLang=en`}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono border border-dashed border-zinc-300 text-zinc-400 bg-zinc-50/70 hover:border-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition"
                                    title="English translation missing - Click to add EN translation"
                                  >
                                    <span>🇬🇧</span>
                                    <span>EN:</span>
                                    <span className="text-zinc-500 font-normal">+ Add</span>
                                  </Link>
                                )}

                                {/* Thai Variant Pill */}
                                {thVariant ? (
                                  <Link
                                    href={`/blogs/${blogId}/posts/${p.id}?lang=th`}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-medium border transition ${
                                      thVariant.status === 'PUBLISHED'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                        : thVariant.status === 'SCHEDULED'
                                        ? 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100'
                                        : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                                    }`}
                                    title={`Thai: "${thVariant.title}" (${thVariant.status}) - Click to edit TH`}
                                  >
                                    <span>🇹🇭</span>
                                    <span className="font-semibold">TH:</span>
                                    <span className="capitalize">{thVariant.status.toLowerCase()}</span>
                                  </Link>
                                ) : (
                                  <Link
                                    href={`/blogs/${blogId}/posts/${p.id}?addLang=th`}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono border border-dashed border-zinc-300 text-zinc-400 bg-zinc-50/70 hover:border-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition"
                                    title="Thai translation missing - Click to add TH translation"
                                  >
                                    <span>🇹🇭</span>
                                    <span>TH:</span>
                                    <span className="text-zinc-500 font-normal">+ Add</span>
                                  </Link>
                                )}
                              </div>

                              {/* Progress Micro-Bar & Status */}
                              <div className="flex items-center gap-2">
                                <div className="flex items-center gap-0.5 w-14 h-1.5 rounded-full overflow-hidden bg-zinc-100">
                                  <div
                                    className={`h-full flex-1 transition-all ${
                                      enVariant?.status === 'PUBLISHED'
                                        ? 'bg-emerald-500'
                                        : enVariant
                                        ? 'bg-amber-400'
                                        : 'bg-zinc-200'
                                    }`}
                                  />
                                  <div
                                    className={`h-full flex-1 transition-all ${
                                      thVariant?.status === 'PUBLISHED'
                                        ? 'bg-emerald-500'
                                        : thVariant
                                        ? 'bg-amber-400'
                                        : 'bg-zinc-200'
                                    }`}
                                  />
                                </div>

                                <span className="text-[10px] font-mono text-zinc-400">
                                  {allPublished ? (
                                    <span className="text-emerald-600 font-medium inline-flex items-center gap-0.5">
                                      <CheckCircle2 className="h-2.5 w-2.5" /> 2/2 Complete
                                    </span>
                                  ) : translatedCount === 2 ? (
                                    <span className="text-amber-600 inline-flex items-center gap-0.5">
                                      <Clock className="h-2.5 w-2.5" /> 2/2 (Drafts)
                                    </span>
                                  ) : (
                                    <span className="text-zinc-500">
                                      1/2 ({enVariant ? 'Needs 🇹🇭' : 'Needs 🇬🇧'})
                                    </span>
                                  )}
                                </span>
                              </div>
                            </div>
                          )
                        })()}
                      </td>

                      <td className="px-4 py-4 text-zinc-500 text-xs">
                        {new Date(p.createdAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {status === 'PUBLISHED' && livePostUrl && (
                            <IconButton
                              label="View Live"
                              variant="ghost"
                              size="sm"
                              icon={<ExternalLink className="h-3.5 w-3.5" />}
                              tooltip="View Live"
                              href={livePostUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            />
                          )}
                          <IconButton
                            label="Edit Post"
                            variant="ghost"
                            size="sm"
                            icon={<Edit3 className="h-3.5 w-3.5" />}
                            tooltip="Edit Post"
                            href={`/blogs/${blogId}/posts/${p.id}`}
                            as={Link}
                          />
                          <IconButton
                            label="Duplicate as Draft"
                            variant="ghost"
                            size="sm"
                            icon={<Copy className="h-3.5 w-3.5" />}
                            tooltip="Duplicate as Draft"
                            onClick={() => handleDuplicateOne(p.id, title)}
                          />
                          <IconButton
                            label="Delete Post"
                            variant="ghost"
                            size="sm"
                            icon={<Trash2 className="h-3.5 w-3.5" />}
                            tooltip="Delete Post"
                            onClick={() => handleDelete(p.id, title)}
                          />
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Floating Bulk Actions Bar */}
      <BulkActionsBar
        selectedCount={selectedIds.length}
        isProcessing={isBatchProcessing}
        processingMessage={batchMessage}
        onClear={() => setSelectedIds([])}
        onDelete={handleBulkDelete}
        onStatusChange={handleBulkStatusChange}
        onToggleFeatured={handleBulkToggleFeatured}
        onDuplicate={handleBulkDuplicate}
        onExport={handleBulkExport}
      />
    </div>
  )
}
