'use client'

import { useEffect, useMemo, useState } from 'react'
import { api, type PostRenderPreview, type PostRenderPreviewDraft } from './api'

type PreviewResult =
  | { status: 'ready'; data: PostRenderPreview }
  | { status: 'unavailable' }

export type PostRenderPreviewState = PreviewResult | { status: 'checking' }

export function usePostRenderPreview(blogId: number | undefined, draft: PostRenderPreviewDraft): PostRenderPreviewState {
  const {
    postId,
    title,
    slug,
    subtitle,
    description,
    contentHtml,
    languageCode,
    isFeatured,
    isPage,
    featuredImageUrl,
    canonicalUrl,
    publishedAt,
    tagIds,
  } = draft
  const tagIdsKey = tagIds?.join(',') ?? ''
  const request = useMemo(() => blogId === undefined ? null : {
    blogId,
    draft: {
      postId,
      title,
      slug,
      subtitle,
      description,
      contentHtml,
      languageCode,
      isFeatured,
      isPage,
      featuredImageUrl,
      canonicalUrl,
      publishedAt,
      tagIds: tagIdsKey ? tagIdsKey.split(',').map(Number) : [],
    },
  }, [
    blogId, postId, title, slug, subtitle, description, contentHtml, languageCode, isFeatured, isPage,
    featuredImageUrl, canonicalUrl, publishedAt, tagIdsKey,
  ])
  const [completed, setCompleted] = useState<{
    request: typeof request
    result: PreviewResult
  } | null>(null)

  useEffect(() => {
    if (!request) return

    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const data = await api.posts.renderPreview(request.blogId, request.draft, controller.signal)
        if (!controller.signal.aborted) setCompleted({ request, result: { status: 'ready', data } })
      } catch {
        if (!controller.signal.aborted) setCompleted({ request, result: { status: 'unavailable' } })
      }
    }, 250)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [request])

  return completed && completed.request === request ? completed.result : { status: 'checking' }
}
