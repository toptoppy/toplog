'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { api } from '@/lib/api'
import { Blog, PostListItem } from '@/lib/types'
import {
  FileText,
  Plus,
  Globe,
  CheckCircle2,
  FileEdit,
  ArrowUpRight,
  ExternalLink,
  Clock,
  Sparkles,
  Layers,
  ArrowRight,
  Settings,
} from 'lucide-react'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Spinner } from '@astryxdesign/core/Spinner'

export default function BlogOverviewPage() {
  const params = useParams()
  const blogId = Number(params.blogId)
  const [blog, setBlog] = useState<Blog | null>(null)
  const [posts, setPosts] = useState<PostListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [publicUrl, setPublicUrl] = useState('')

  useEffect(() => {
    async function loadData() {
      try {
        const [b, p] = await Promise.all([
          api.blogs.get(blogId),
          api.posts.list(blogId),
        ])
        setBlog(b)
        setPosts(p)

        if (typeof window !== 'undefined') {
          if (b.customDomain) {
            setPublicUrl(`https://${b.customDomain}`)
          } else {
            const host = window.location.hostname
            const proto = window.location.protocol
            const parts = host.split('.')
            let base = 'localhost'
            if (parts.length > 1 && !host.endsWith('localhost')) {
              base = parts.slice(1).join('.')
            }
            setPublicUrl(`${proto}//${b.subdomain}.${base}`)
          }
        }
      } catch (err) {
        console.error('Failed to load overview data', err)
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [blogId])

  if (loading || !blog) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Spinner size="md" aria-label="Loading overview" />
      </div>
    )
  }

  const publishedCount = posts.filter((p) => p.variant?.status === 'PUBLISHED').length
  const draftCount = posts.filter((p) => p.variant?.status === 'DRAFT').length
  const scheduledCount = posts.filter((p) => p.variant?.status === 'SCHEDULED').length
  const recentPosts = posts.slice(0, 5)

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-8">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-zinc-200/80">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge label={blog.subdomain} variant="neutral" />
            {blog.customDomain && (
              <Badge label={blog.customDomain} variant="info" icon={<Globe className="h-3 w-3" />} />
            )}
            <span className="text-xs font-mono text-zinc-400 uppercase tracking-wider">
              {blog.defaultLanguage}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">{blog.title}</h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            {blog.description || 'Manage content, analytics, and publication settings'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {publicUrl && (
            <Button
              label="Visit Site"
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              variant="secondary"
              size="sm"
              icon={<ExternalLink className="h-3.5 w-3.5" />}
            />
          )}
          <Button
            label="Settings"
            href={`/blogs/${blogId}/settings`}
            as={Link}
            variant="secondary"
            size="sm"
            icon={<Settings className="h-3.5 w-3.5" />}
          />
          <Button
            label="New Post"
            href={`/blogs/${blogId}/posts/new`}
            as={Link}
            variant="primary"
            size="sm"
            icon={<Plus className="h-3.5 w-3.5" />}
          />
        </div>
      </div>

      {/* Metric Cards - Astryx Stat Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Posts */}
        <Card padding={5} className="group transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-medium text-zinc-400 uppercase tracking-wider">
              Total Posts
            </span>
            <div className="flex h-7 w-7 items-center justify-center rounded-inner bg-zinc-100 text-zinc-600 group-hover:bg-zinc-200/80 transition shadow-astryx-low">
              <FileText className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-zinc-900">{posts.length}</span>
            <span className="text-xs text-zinc-400">articles</span>
          </div>
        </Card>

        {/* Published */}
        <Card padding={5} className="group transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-medium text-zinc-400 uppercase tracking-wider">
              Published
            </span>
            <div className="flex h-7 w-7 items-center justify-center rounded-inner bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100 transition shadow-astryx-low">
              <CheckCircle2 className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-zinc-900">{publishedCount}</span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
              Live
            </span>
          </div>
        </Card>

        {/* Drafts */}
        <Card padding={5} className="group transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-medium text-zinc-400 uppercase tracking-wider">
              In Draft
            </span>
            <div className="flex h-7 w-7 items-center justify-center rounded-inner bg-amber-50 text-amber-600 group-hover:bg-amber-100 transition shadow-astryx-low">
              <FileEdit className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-zinc-900">{draftCount}</span>
            <span className="text-xs text-zinc-400">unpublished</span>
          </div>
        </Card>

        {/* Scheduled / Status */}
        <Card padding={5} className="group transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-medium text-zinc-400 uppercase tracking-wider">
              Scheduled
            </span>
            <div className="flex h-7 w-7 items-center justify-center rounded-inner bg-purple-50 text-purple-600 group-hover:bg-purple-100 transition shadow-astryx-low">
              <Clock className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-zinc-900">{scheduledCount}</span>
            <span className="text-xs text-zinc-400">queued</span>
          </div>
        </Card>
      </div>

      {/* Quick Info & Health Banner */}
      <Banner
        status="success"
        title="TopLog Multi-Tenant Engine Active"
        description="Serving posts with PostgreSQL 18 & Ktor 3 high-speed cached variants."
        container="section"
        icon={<Sparkles className="h-5 w-5" />}
        endContent={(
          <Button
            label="View Analytics"
            href={`/blogs/${blogId}/analytics`}
            as={Link}
            variant="secondary"
            size="sm"
            endContent={<ArrowRight className="h-3.5 w-3.5" />}
          />
        )}
      />

      {/* Recent Posts Section */}
      <Card padding={0} className="overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 bg-zinc-50/60">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-mono font-semibold uppercase tracking-wider text-zinc-700">
              Recent Posts
            </h2>
            <span className="rounded-full bg-zinc-200/80 px-2 py-0.5 text-[10px] font-mono font-medium text-zinc-600">
              {posts.length}
            </span>
          </div>
            <Button
              label="View all posts"
              href={`/blogs/${blogId}/posts`}
              as={Link}
              variant="ghost"
              size="sm"
              endContent={<ArrowRight className="h-3.5 w-3.5" />}
            />
        </div>

        {recentPosts.length === 0 ? (
          <EmptyState
            title="No posts written yet"
            description="Get started by drafting your first article with markdown or rich text."
            icon={<FileText className="h-6 w-6" />}
            actions={(
              <Button
                label="Write First Post"
                href={`/blogs/${blogId}/posts/new`}
                as={Link}
                variant="primary"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
              />
            )}
          />
        ) : (
          <div className="divide-y divide-zinc-100">
            {recentPosts.map((p) => {
              const status = p.variant?.status || 'DRAFT'
              const postSlug = p.variant?.slug || ''
              const livePostUrl = publicUrl ? `${publicUrl}/${postSlug}` : null

              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-6 py-4 hover:bg-zinc-50/80 transition group"
                >
                  <div className="min-w-0 flex-1 pr-4">
                    <div className="flex items-center gap-2.5">
                      <Link
                        href={`/blogs/${blogId}/posts/${p.id}`}
                        className="font-medium text-zinc-900 hover:text-blue-600 text-sm truncate transition"
                      >
                        {p.variant?.title || 'Untitled Post'}
                      </Link>
                      {p.isFeatured && (
                          <Badge label="Featured" variant="warning" />
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge
                        label={status}
                        variant={status === 'PUBLISHED' ? 'success' : status === 'SCHEDULED' ? 'info' : 'neutral'}
                      />
                      <span className="text-xs font-mono text-zinc-400">/{postSlug}</span>
                      <span className="text-zinc-300">&bull;</span>
                      <span className="text-xs text-zinc-400">
                        {new Date(p.createdAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {status === 'PUBLISHED' && livePostUrl && (
                      <Button
                        label="View live post"
                        href={livePostUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        variant="ghost"
                        size="sm"
                        isIconOnly
                        icon={<ArrowUpRight className="h-3.5 w-3.5" />}
                      />
                    )}
                    <Button
                      label="Edit"
                      href={`/blogs/${blogId}/posts/${p.id}`}
                      as={Link}
                      variant="secondary"
                      size="sm"
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>
    </div>
  )
}
