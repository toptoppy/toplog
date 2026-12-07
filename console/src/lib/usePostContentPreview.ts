'use client'

import { useEffect, useMemo, useState } from 'react'
import { api, type PostContentDraft, type PostContentPreview } from './api'

type PreviewResult =
  | { status: 'ready'; data: PostContentPreview }
  | { status: 'unavailable' }

export type PostContentPreviewState = PreviewResult | { status: 'checking' }

export function usePostContentPreview(
  blogId: number,
  enabled: boolean,
  { title, description, contentHtml, languageCode }: PostContentDraft,
): PostContentPreviewState {
  const request = useMemo(() => enabled ? {
    blogId,
    draft: { title, description, contentHtml, languageCode },
  } : null, [enabled, blogId, title, description, contentHtml, languageCode])
  const [completed, setCompleted] = useState<{
    request: typeof request
    result: PreviewResult
  } | null>(null)

  useEffect(() => {
    if (!request) return

    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const data = await api.posts.previewContent(request.blogId, request.draft, controller.signal)
        if (!controller.signal.aborted) setCompleted({ request, result: { status: 'ready', data } })
      } catch {
        if (!controller.signal.aborted) setCompleted({ request, result: { status: 'unavailable' } })
      }
    }, 300)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [request])

  return completed && completed.request === request ? completed.result : { status: 'checking' }
}
