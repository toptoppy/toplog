'use client'

import { useMemo, useRef } from 'react'
import { prepareArticleHtml } from './article-html'

export default function ArticlePreview({ html, languageCode, thai, featuredImageUrl, description, tags = [], readingMinutes = 1 }: {
  html: string
  languageCode: string
  thai: boolean
  featuredImageUrl?: string | null
  description?: string
  tags?: string[]
  readingMinutes?: number
}) {
  const preview = useRef<HTMLDivElement>(null)
  const article = useMemo(() => prepareArticleHtml(html), [html])
  const title = thai ? 'สารบัญ' : 'Table of contents'

  return (
    <div className="editor-preview prose text-console-ink" lang={languageCode}>
      {featuredImageUrl && (
        <figure className="mb-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="block max-h-[480px] w-full rounded-[12px] border border-console-line object-cover" src={featuredImageUrl} alt="" />
        </figure>
      )}
      {(description || tags.length > 0 || readingMinutes > 0) && (
        <header className="mb-6 border-b border-console-line pb-4 text-sm text-console-muted" aria-label={thai ? 'รายละเอียดบทความ' : 'Article details'}>
          {description && <p className="mb-2 text-base leading-relaxed text-console-ink">{description}</p>}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{thai ? `อ่านประมาณ ${readingMinutes} นาที` : `${readingMinutes} min read`}</span>
            {tags.length > 0 && <span aria-hidden="true">·</span>}
            {tags.map(tag => <span key={tag} className="rounded-full bg-console-paper px-2 py-1">{tag}</span>)}
          </div>
        </header>
      )}
      {article.headings.length >= 2 && (
        <nav aria-label={title} className="article-contents">
          <details open>
            <summary>{title}</summary>
            <ul>
              {article.headings.map(heading => (
                <li key={heading.id} className={heading.nested ? 'article-contents-nested' : undefined}>
                  <a href={`#${encodeURIComponent(heading.id)}`} onClick={event => {
                    const target = preview.current?.querySelector<HTMLElement>(`#${CSS.escape(heading.id)}`)
                    if (!target) return
                    event.preventDefault()
                    target.tabIndex = -1
                    target.focus()
                  }}>{heading.label}</a>
                </li>
              ))}
            </ul>
          </details>
        </nav>
      )}
      <div
        ref={preview}
        dangerouslySetInnerHTML={{
          __html: article.html || `<p class="text-console-muted">${thai ? 'ยังไม่มีเนื้อหาให้ดูตัวอย่าง' : 'No content to preview.'}</p>`,
        }}
      />
    </div>
  )
}
