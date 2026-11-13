'use client'

import React, { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { api } from '@/lib/api'
import { Comment, CommentStatus } from '@/lib/types'
import {
  MessageSquare,
  CheckCircle2,
  Trash2,
  ShieldAlert,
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

export default function CommentsPage() {
  const params = useParams()
  const blogId = Number(params.blogId)

  const [comments, setComments] = useState<Comment[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<'ALL' | CommentStatus>('ALL')
  const [search, setSearch] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const loadComments = async (filterStatus?: CommentStatus) => {
    setLoading(true)
    try {
      const res = await api.comments.list(blogId, filterStatus)
      setComments(res)
    } catch (err: any) {
      setError(err.message || 'Failed to load comments')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (blogId) {
      loadComments(statusFilter === 'ALL' ? undefined : statusFilter)
    }
  }, [blogId, statusFilter])

  const handleUpdateStatus = async (commentId: number, newStatus: CommentStatus) => {
    try {
      await api.comments.updateStatus(blogId, commentId, newStatus)
      setMessage(`Comment marked as ${newStatus}`)
      loadComments(statusFilter === 'ALL' ? undefined : statusFilter)
    } catch (err: any) {
      setError(err.message || 'Failed to update comment status')
    }
  }

  const handleDeleteComment = async (commentId: number) => {
    if (!confirm('Are you sure you want to delete this comment?')) return

    try {
      await api.comments.delete(blogId, commentId)
      setMessage('Comment deleted successfully')
      loadComments(statusFilter === 'ALL' ? undefined : statusFilter)
    } catch (err: any) {
      setError(err.message || 'Failed to delete comment')
    }
  }

  const filtered = comments.filter((c) => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      c.authorName.toLowerCase().includes(q) ||
      c.authorEmail.toLowerCase().includes(q) ||
      c.content.toLowerCase().includes(q) ||
      (c.postTitle && c.postTitle.toLowerCase().includes(q))
    )
  })

  return (
    <div className="max-w-6xl mx-auto space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-blue-50 p-2 text-blue-600">
              <MessageSquare className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Comments & Moderation
              </h1>
              <p className="text-sm text-slate-500">
                Review reader replies, moderate spam, and engage with your audience.
              </p>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <Banner status="error" title={error} container="section" />
      )}
      {message && (
        <Banner status="success" title={message} container="section" />
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="w-full sm:w-80">
          <TextInput
            type="text"
            label="Search comments"
            isLabelHidden
            value={search}
            onChange={setSearch}
            placeholder="Search by author, content, or post..."
            htmlName="commentSearch"
            width="100%"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          <SegmentedControl
            label="Filter comments by status"
            size="sm"
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as 'ALL' | CommentStatus)}
          >
            <SegmentedControlItem value="ALL" label="ALL" />
            <SegmentedControlItem value="PENDING" label="PENDING" />
            <SegmentedControlItem value="APPROVED" label="APPROVED" />
            <SegmentedControlItem value="SPAM" label="SPAM" />
          </SegmentedControl>
        </div>
      </div>

      {/* Comments List */}
      <Card padding={0} className="overflow-hidden">
        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <Spinner size="md" aria-label="Loading comments" />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="h-12 w-12 text-slate-300" />}
            title="No comments found"
            description={
              search || statusFilter !== 'ALL'
                ? 'Try adjusting your filters.'
                : 'Reader comments on your blog posts will appear here for review.'
            }
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((comment) => (
              <div
                key={comment.id}
                className="p-6 hover:bg-slate-50 transition flex flex-col md:flex-row items-start justify-between gap-6"
              >
                <div className="space-y-2 max-w-2xl">
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-slate-900 text-sm">
                      {comment.authorName}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      &lt;{comment.authorEmail}&gt;
                    </span>
                    <Badge
                      label={comment.status}
                      variant={
                        comment.status === 'APPROVED'
                          ? 'success'
                          : comment.status === 'SPAM'
                          ? 'error'
                          : 'warning'
                      }
                    />
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100 font-sans">
                    {comment.content}
                  </p>

                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    <span>
                      On post:{' '}
                      <Link
                        href={`/blogs/${blogId}/posts/${comment.postId}`}
                        className="font-medium text-blue-600 hover:underline"
                      >
                        {comment.postTitle || `Post #${comment.postId}`}
                      </Link>
                    </span>
                    <span>•</span>
                    <span>{new Date(comment.createdAt).toLocaleString()}</span>
                  </div>
                </div>

                {/* Moderation Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  {comment.status !== 'APPROVED' && (
                    <Button
                      label="Approve"
                      variant="secondary"
                      size="sm"
                      icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      onClick={() => handleUpdateStatus(comment.id, 'APPROVED')}
                    />
                  )}

                  {comment.status !== 'SPAM' && (
                    <Button
                      label="Spam"
                      variant="secondary"
                      size="sm"
                      icon={<ShieldAlert className="h-3.5 w-3.5" />}
                      tooltip="Mark as Spam"
                      onClick={() => handleUpdateStatus(comment.id, 'SPAM')}
                    />
                  )}

                  <IconButton
                    label="Delete Comment"
                    variant="ghost"
                    size="sm"
                    icon={<Trash2 className="h-4 w-4" />}
                    tooltip="Delete Comment"
                    onClick={() => handleDeleteComment(comment.id)}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
