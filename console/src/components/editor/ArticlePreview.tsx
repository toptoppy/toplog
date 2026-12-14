'use client'

import { useMemo } from 'react'
import { usePostRenderPreview } from '@/lib/usePostRenderPreview'

function publicOrigin(publicPostUrl?: string) {
  if (!publicPostUrl) return undefined
  try {
    return new URL(publicPostUrl).origin
  } catch {
    return undefined
  }
}

export default function ArticlePreview({
  html,
  blogId,
  languageCode,
  thai,
  featuredImageUrl,
  subtitle,
  description,
  title,
  slug,
  postId,
  isFeatured,
  isPage,
  canonicalUrl,
  publishedAt,
  tagIds,
  publicPostUrl,
}: {
  html: string
  blogId?: number
  languageCode: string
  thai: boolean
  featuredImageUrl?: string | null
  subtitle?: string | null
  description?: string
  title: string
  slug: string
  postId?: number
  isFeatured?: boolean
  isPage?: boolean
  canonicalUrl?: string | null
  publishedAt?: string | null
  tagIds?: number[]
  publicPostUrl?: string
}) {
  const baseUrl = publicOrigin(publicPostUrl)
  const preview = usePostRenderPreview(blogId, {
    postId,
    title,
    slug,
    subtitle,
    description,
    contentHtml: html,
    languageCode,
    isFeatured,
    isPage,
    featuredImageUrl,
    canonicalUrl,
    publishedAt,
    tagIds,
  })
  const srcDoc = useMemo(() => {
    if (preview.status !== 'ready') return ''
    if (!baseUrl || !/<head(?:\s[^>]*)?>/i.test(preview.data.html)) return preview.data.html
    const escapedBaseUrl = baseUrl
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
    return preview.data.html.replace(
      /<head(?:\s[^>]*)?>/i,
      match => `${match}<base href="${escapedBaseUrl}/">`,
    )
  }, [preview, baseUrl])

  return (
    <div className="editor-preview text-console-ink" lang={languageCode} aria-busy={preview.status === 'checking'}>
      {preview.status === 'checking' && (
        <p className="p-6 text-sm text-console-muted" role="status">
          {thai ? 'กำลังสร้างตัวอย่างตามธีมของบล็อก…' : 'Rendering the blog theme preview…'}
        </p>
      )}
      {preview.status === 'unavailable' && (
        <p className="p-6 text-sm text-console-muted" role="status">
          {thai ? 'ไม่สามารถสร้างตัวอย่างได้ ลองอีกครั้งในภายหลัง' : 'The article preview is unavailable. Try again shortly.'}
        </p>
      )}
      {preview.status === 'ready' && (
        <iframe
          title={thai ? 'ตัวอย่างบทความตามธีมบล็อก' : 'Article preview using the blog theme'}
          sandbox=""
          referrerPolicy="no-referrer"
          srcDoc={srcDoc}
          className="block h-[min(75vh,900px)] min-h-[560px] w-full border-0 bg-white"
        />
      )}
    </div>
  )
}
