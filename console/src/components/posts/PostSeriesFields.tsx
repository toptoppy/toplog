'use client'

import React, { useEffect, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { api } from '@/lib/api'
import { parseSeriesOrder, seriesFormFromPost, type SeriesForm } from '@/lib/post-series'

interface PostSeriesFieldsProps {
  blogId: number
  postId: number
  value: SeriesForm
  onChange: (value: SeriesForm) => void
}

export default function PostSeriesFields({ blogId, postId, value, onChange }: PostSeriesFieldsProps) {
  const slug = value.slug.trim().toLowerCase()
  const order = parseSeriesOrder(value.order)
  const [checked, setChecked] = useState<{ key: string; duplicate: boolean | null }>()
  const key = `${blogId}:${postId}:${slug}:${order}`

  useEffect(() => {
    if (order === null || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 255) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const result = await api.posts.checkSeriesOrder(blogId, postId, slug, order, controller.signal)
        if (!controller.signal.aborted) setChecked({ key, duplicate: result.duplicate })
      } catch {
        if (!controller.signal.aborted) setChecked({ key, duplicate: null })
      }
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [blogId, postId, slug, order, key])

  const warning = checked?.key === key && (checked.duplicate
    ? 'Another post in this series has this order. Readers will see the older publication first.'
    : checked.duplicate === null ? 'Could not check for a duplicate series order.' : '')

  return (
    <section className="space-y-2" aria-labelledby="post-series-heading">
      <h4 id="post-series-heading" className="text-sm font-semibold text-console-ink">Series</h4>
      <p className="text-sm text-console-muted">Optional. Change these settings for all languages of this post.</p>
      <TextInput label="Series URL slug" value={value.slug} placeholder="beyond-the-code"
        onChange={(slug) => onChange({ ...value, slug })} />
      <TextInput label="Series title" value={value.title}
        onChange={(title) => onChange({ ...value, title })} />
      <TextInput label="Series order" value={value.order} placeholder="Leave blank to list last"
        onChange={(order) => onChange({ ...value, order })} />
      <p role="status" className={warning ? 'text-sm text-console-warning' : 'sr-only'}>{warning || ''}</p>
      {(value.slug || value.title || value.order) && (
        <Button label="Clear series fields" variant="ghost" size="sm" onClick={() => onChange(seriesFormFromPost())} />
      )}
    </section>
  )
}
