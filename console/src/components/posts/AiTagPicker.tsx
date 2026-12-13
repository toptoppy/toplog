'use client'

import { useEffect, useRef, useState } from 'react'
import { api, type PostContentDraft } from '@/lib/api'
import type { AiStatus, Tag } from '@/lib/types'

interface Props {
  blogId: number
  postId: number
  draft: PostContentDraft
  selected: number[]
  onApply: (ids: number[], tags: Tag[]) => void
  provider: AiStatus | null
  canManageTags: boolean
}

export default function AiTagPicker({ blogId, postId, draft, selected, onApply, provider, canManageTags }: Props) {
  const [catalog, setCatalog] = useState<Tag[]>([])
  const [pending, setPending] = useState<{ ids: number[]; snapshot: string } | null>(null)
  const [suggestions, setSuggestions] = useState<{ names: string[]; snapshot: string } | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const snapshot = JSON.stringify([draft.languageCode, draft.title, draft.contentHtml])
  const latest = useRef(snapshot)
  latest.current = snapshot
  const selectedIds = pending?.snapshot === snapshot ? pending.ids : selected
  const names = suggestions?.snapshot === snapshot ? suggestions.names : []
  const aiEnabled = provider?.configured && provider.editorialEnabled !== false

  useEffect(() => {
    let active = true
    api.tags.list(blogId).then(tags => {
      if (active) setCatalog(tags)
    }, failure => {
      if (active) setError(failure.message)
    })
    return () => { active = false }
  }, [blogId])

  async function suggest() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await api.ai.suggestTags(blogId, postId, draft)
      if (latest.current !== snapshot) return
      setPending({ ids: Array.from(new Set([...selectedIds, ...result.tagIds])), snapshot })
      setSuggestions({ names: result.newTags, snapshot })
      setMessage(result.tagIds.length || result.newTags.length
        ? 'Review the selection before applying it.' : 'No relevant tags suggested.')
    } catch (failure) {
      if (latest.current === snapshot) setError(failure instanceof Error ? failure.message : 'Could not suggest tags.')
    } finally {
      setBusy(false)
    }
  }

  async function create(name: string) {
    setBusy(true)
    setError('')
    try {
      const slug = Array.from(name.normalize('NFKC').toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '')).slice(0, 100).join('').replace(/-$/g, '')
      if (!slug) throw new Error('This tag needs a name containing letters or numbers.')
      const tag = await api.tags.create(blogId, { name, slug })
      setCatalog(value => [...value.filter(item => item.id !== tag.id), tag])
      if (latest.current === snapshot) {
        setPending({ ids: Array.from(new Set([...selectedIds, tag.id])), snapshot })
        setSuggestions({ names: names.filter(item => item !== name), snapshot })
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not create the tag.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <fieldset className="space-y-2 rounded border p-3 text-sm" aria-busy={busy}>
      <legend className="px-1 font-semibold">Tags</legend>
      <p className="text-console-muted">{provider?.editorialEnabled === false ? 'AI editing is disabled for this blog.' : aiEnabled
        ? `${provider.provider} receives this draft’s text and the blog’s tag catalog.`
        : 'Configure an AI provider to generate tags.'}</p>
      <button type="button" className="rounded border px-3 py-2" onClick={suggest}
        disabled={busy || !aiEnabled || !draft.contentHtml.trim()}>
        {busy ? 'Working…' : 'Auto-tag with AI'}
      </button>
      <ul className="max-h-48 space-y-1 overflow-auto">
        {catalog.map(tag => <li key={tag.id}>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={selectedIds.includes(tag.id)} disabled={busy}
              onChange={event => setPending({
                ids: event.target.checked ? [...selectedIds, tag.id] : selectedIds.filter(id => id !== tag.id),
                snapshot,
              })} />
            {tag.name}
          </label>
        </li>)}
      </ul>
      {canManageTags && names.map(name => <button type="button" key={name} className="mr-2 rounded border px-2 py-1"
        disabled={busy} onClick={() => create(name)}>Create tag: {name}</button>)}
      {pending?.snapshot === snapshot && <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded border px-3 py-2" disabled={busy} onClick={() => {
          onApply(selectedIds, catalog)
          setPending(null)
          setSuggestions(null)
          setMessage('Tag changes applied to the draft.')
        }}>Apply tags to draft</button>
        <button type="button" className="rounded border px-3 py-2" disabled={busy} onClick={() => {
          setPending(null)
          setSuggestions(null)
          setMessage('')
        }}>Discard selection</button>
      </div>}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert" className="text-sm text-console-danger">{error}</p>}
    </fieldset>
  )
}
