'use client'

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { FileText, Search } from 'lucide-react'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { IconButton } from '@astryxdesign/core/IconButton'
import { TextInput } from '@astryxdesign/core/TextInput'
import { api } from '@/lib/api'
import type { PostListItem } from '@/lib/types'

interface Destination {
  label: string
  href: string
}

export default function StudioSearch({ blogId, destinations }: { blogId: number; destinations: Destination[] }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState<{ posts: PostListItem[]; failed: boolean } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLDivElement>(null)

  function changeOpen(next: boolean) {
    setOpen(next)
    setQuery('')
    setIndex(null)
  }

  useLayoutEffect(() => {
    const shortcut = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229 || event.altKey || event.shiftKey ||
          !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return
      if (!open && document.querySelector('dialog[open]')) return
      event.preventDefault()
      changeOpen(!open)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [open])

  useEffect(() => {
    if (!open) return
    let current = true
    api.posts.list(blogId).then(
      posts => { if (current) setIndex({ posts, failed: false }) },
      () => { if (current) setIndex({ posts: [], failed: true }) },
    )
    return () => { current = false }
  }, [blogId, open])

  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  const matches = (text: string) => terms.every(term => text.toLocaleLowerCase().includes(term))
  const pages = destinations.filter(page => matches(page.label))
  const posts = terms.length ? (index?.posts ?? []).flatMap(post => {
    const variants = post.variants?.length ? post.variants : post.variant ? [post.variant] : []
    const match = variants.find(variant => matches(`${variant.title} ${variant.slug}`))
    return match ? [{ id: post.id, title: match.title, language: match.languageCode, status: match.status }] : []
  }).slice(0, 8) : []

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
    const links = Array.from(results.current?.querySelectorAll('a') ?? [])
    const fromInput = event.target === input.current
    const focused = links.findIndex(link => link === document.activeElement)
    if (!fromInput && focused === -1) return
    if (event.key === 'Enter' && fromInput && links.length) {
      event.preventDefault()
      links[0].click()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (event.key === 'ArrowUp' && focused === 0) input.current?.focus()
      else links[fromInput && event.key === 'ArrowUp' ? links.length - 1 : focused + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
    }
  }

  const row = 'flex min-h-10 min-w-0 items-center gap-2 rounded-inner px-3 py-2 text-sm text-console-ink hover:bg-console-selection focus-visible:bg-console-selection'

  return (
    <>
      <IconButton
        label="Search Studio"
        tooltip="Search Studio (⌘K / Ctrl+K)"
        aria-keyshortcuts="Meta+K Control+K"
        variant="ghost"
        icon={<Search size={16} className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
        onClick={() => changeOpen(true)}
      />
      <Dialog isOpen={open} onOpenChange={changeOpen} purpose="info" width={544}>
        <DialogHeader title="Search Studio" onOpenChange={changeOpen} />
        {open && (
          <div className="mt-4 space-y-4" onKeyDown={handleKeys}>
            <TextInput
              ref={input}
              type="search"
              label="Search posts and pages"
              isLabelHidden
              placeholder="Search posts and pages…"
              hasAutoFocus
              width="100%"
              value={query}
              onChange={setQuery}
            />
            <div ref={results} className="max-h-[50dvh] space-y-4 overflow-y-auto overscroll-contain px-1 py-1">
              {pages.length > 0 && (
                <section aria-label="Studio pages">
                  <h3 className="px-3 text-xs font-medium text-console-muted">Studio pages</h3>
                  {pages.map(page => (
                    <Link key={page.href} href={page.href} className={row} onClick={() => changeOpen(false)}>
                      {page.label}
                    </Link>
                  ))}
                </section>
              )}
              {posts.length > 0 && (
                <section aria-label="Posts">
                  <h3 className="px-3 text-xs font-medium text-console-muted">Posts</h3>
                  {posts.map(post => (
                    <Link key={post.id} href={`/blogs/${blogId}/posts/${post.id}?lang=${encodeURIComponent(post.language)}`} className={row} onClick={() => changeOpen(false)}>
                      <FileText size={16} strokeWidth={1.5} className="h-4 w-4 shrink-0 text-console-muted" aria-hidden="true" />
                      <span className="min-w-0 flex-1 break-words">{post.title}</span>
                      <span className="shrink-0 text-xs text-console-muted">{post.language.toUpperCase()} · {post.status.toLowerCase()}</span>
                    </Link>
                  ))}
                </section>
              )}
              {terms.length > 0 && (!index || index.failed || (!pages.length && !posts.length)) && (
                <p role="status" className="px-3 text-sm text-console-muted">
                  {!index ? 'Loading posts…' : index.failed ? 'Could not load posts. Reopen search to try again.' : 'No matching posts or pages'}
                </p>
              )}
            </div>
          </div>
        )}
      </Dialog>
    </>
  )
}
