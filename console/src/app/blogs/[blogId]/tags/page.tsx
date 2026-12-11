'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { api } from '@/lib/api'
import { Tag } from '@/lib/types'
import { Plus, Tag as TagIcon, Trash2, Edit2, Palette } from 'lucide-react'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Spinner } from '@astryxdesign/core/Spinner'
import { TextInput } from '@astryxdesign/core/TextInput'

const TAG_COLOR_PRESETS = [
  { name: 'Slate', value: '#64748B' },
  { name: 'Blue', value: '#2563EB' },
  { name: 'Emerald', value: '#059669' },
  { name: 'Purple', value: '#7C3AED' },
  { name: 'Amber', value: '#D97706' },
  { name: 'Rose', value: '#E11D48' },
  { name: 'Cyan', value: '#0891B2' },
  { name: 'Indigo', value: '#4F46E5' },
]

export default function TagsPage() {
  const params = useParams()
  const blogId = Number(params.blogId)

  const [tags, setTags] = useState<Tag[]>([])
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [color, setColor] = useState('#2563EB')
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')

  // Editing Tag State
  const [editingTag, setEditingTag] = useState<Tag | null>(null)
  const [editName, setEditName] = useState('')
  const [editSlug, setEditSlug] = useState('')
  const [editColor, setEditColor] = useState('')
  const [updating, setUpdating] = useState(false)

  const fetchTags = async () => {
    try {
      const data = await api.tags.list(blogId)
      setTags(data)
    } catch (err: any) {
      setError(err.message || 'Failed to load tags')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchTags()
  }, [blogId])

  const handleNameChange = (val: string) => {
    setName(val)
    if (!slug) {
      setSlug(
        val
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
      )
    }
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !slug.trim()) return

    setCreating(true)
    setError('')

    try {
      const created = await api.tags.create(blogId, {
        name: name.trim(),
        slug: slug.trim(),
        color: color || undefined,
      })
      setTags((prev) => [...prev, created])
      setName('')
      setSlug('')
    } catch (err: any) {
      setError(err.message || 'Failed to create tag')
    } finally {
      setCreating(false)
    }
  }

  const startEdit = (tag: Tag) => {
    setEditingTag(tag)
    setEditName(tag.name)
    setEditSlug(tag.slug)
    setEditColor(tag.color || '#2563EB')
  }

  const cancelEdit = () => {
    setEditingTag(null)
  }

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingTag || !editName.trim() || !editSlug.trim()) return

    setUpdating(true)
    try {
      const updated = await api.tags.update(blogId, editingTag.id, {
        name: editName.trim(),
        slug: editSlug.trim(),
        color: editColor || undefined,
      })
      setTags((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
      setEditingTag(null)
    } catch (err: any) {
      alert(err.message || 'Failed to update tag')
    } finally {
      setUpdating(false)
    }
  }

  const handleDelete = async (tagId: number, tagName: string) => {
    if (!confirm(`Delete tag "${tagName}"?`)) return

    try {
      await api.tags.delete(blogId, tagId)
      setTags((prev) => prev.filter((t) => t.id !== tagId))
    } catch (err: any) {
      alert(err.message || 'Failed to delete tag')
    }
  }

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Spinner size="md" aria-label="Loading tags" />
      </div>
    )
  }

  return (
    <div className="w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8">
      <div>
        <h1 className="text-2xl font-semibold text-console-ink">Tags</h1>
        <p className="mt-1 text-sm text-console-muted">
          Group related posts and give each tag a color.
        </p>
      </div>

      {error && (
        <Banner status="error" title={error} container="section" />
      )}

      {/* Create Tag Card */}
      <form onSubmit={handleCreate}>
        <Card padding={5} className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row items-end gap-3">
            <div className="w-full sm:flex-1">
              <TextInput
                type="text"
                label="Tag name"
                isRequired
                placeholder="e.g. Architecture"
                value={name}
                onChange={handleNameChange}
                htmlName="tagName"
                width="100%"
              />
            </div>

            <div className="w-full sm:flex-1">
              <TextInput
                type="text"
                label="Tag slug"
                isRequired
                placeholder="e.g. architecture"
                value={slug}
                onChange={(val) => setSlug(val.toLowerCase())}
                htmlName="tagSlug"
                width="100%"
              />
            </div>

            <Button
              label="Add tag"
              variant="primary"
              type="submit"
              icon={creating ? undefined : <Plus className="h-4 w-4" />}
              isLoading={creating}
              isDisabled={creating}
            />
          </div>

          {/* Color Palette Swatches */}
          <div className="flex flex-wrap items-center gap-3 border-t border-console-line pt-4">
            <span className="flex items-center gap-2 text-sm font-medium text-console-muted">
              <Palette className="size-4" aria-hidden="true" /> Tag color
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {TAG_COLOR_PRESETS.map((p) => {
                const active = color === p.value
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setColor(p.value)}
                    aria-pressed={active}
                    className={`flex min-h-8 items-center gap-2 rounded-inner border px-2 text-xs font-medium text-console-ink transition-colors ${
                      active
                        ? 'border-console-accent bg-console-selection font-semibold'
                        : 'border-console-line bg-console-panel hover:bg-console-selection'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: p.value }}
                    />
                    <span>{p.name}</span>
                  </button>
                )
              })}
            </div>

            {/* Badge Preview */}
            <div className="flex min-w-0 items-center gap-2 sm:ml-auto">
              <span className="text-xs text-console-muted">Preview</span>
              <span
                className="inline-flex min-w-0 items-center gap-2 rounded-inner border border-console-line bg-console-selection px-2 py-1 text-xs font-semibold text-console-ink"
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
                <span className="break-all">#{name.trim() || 'preview'}</span>
              </span>
            </div>
          </div>
        </Card>
      </form>

      {/* Tags List */}
      <Card padding={0} className="overflow-hidden">
        {tags.length === 0 ? (
          <EmptyState
            isCompact
            icon={<TagIcon className="size-6 text-console-muted" />}
            title="No tags yet"
            description="Add a tag above to start grouping posts."
          />
        ) : (
          <div className="divide-y divide-console-line">
            {tags.map((t) => {
              const isEditing = editingTag?.id === t.id
              const tagColor = t.color || '#64748B'

              if (isEditing) {
                return (
                  <form
                    key={t.id}
                    onSubmit={handleUpdate}
                    className="p-4 bg-slate-50 flex flex-col gap-3"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex-1 min-w-[120px]">
                        <TextInput
                          type="text"
                          label="Edit tag name"
                          isLabelHidden
                          value={editName}
                          onChange={setEditName}
                          placeholder="Tag Name"
                          htmlName="editTagName"
                          width="100%"
                        />
                      </div>
                      <div className="flex-1 min-w-[120px]">
                        <TextInput
                          type="text"
                          label="Edit tag slug"
                          isLabelHidden
                          value={editSlug}
                          onChange={(val) => setEditSlug(val.toLowerCase())}
                          placeholder="Tag Slug"
                          htmlName="editTagSlug"
                          width="100%"
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        {TAG_COLOR_PRESETS.map((p) => (
                          <button
                            key={p.value}
                            type="button"
                            onClick={() => setEditColor(p.value)}
                            title={p.name}
                            className={`h-5 w-5 rounded-full transition border ${
                              editColor === p.value
                                ? 'scale-125 border-slate-900 shadow-xs'
                                : 'border-transparent'
                            }`}
                            style={{ backgroundColor: p.value }}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-1 ml-auto">
                        <Button
                          label="Save"
                          variant="primary"
                          size="sm"
                          type="submit"
                          isLoading={updating}
                          isDisabled={updating}
                        />
                        <Button
                          label="Cancel"
                          variant="ghost"
                          size="sm"
                          onClick={cancelEdit}
                        />
                      </div>
                    </div>
                  </form>
                )
              }

              return (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-console-selection"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-3">
                    <span
                      className="inline-flex min-w-0 items-center gap-2 rounded-inner border border-console-line bg-console-panel px-2 py-1 text-xs font-semibold text-console-ink"
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tagColor }} />
                      <span className="break-all">#{t.name}</span>
                    </span>
                    <span className="break-all font-mono text-xs text-console-muted">/tag/{t.slug}</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <IconButton
                      label="Edit Tag"
                      variant="ghost"
                      size="sm"
                      icon={<Edit2 className="h-3.5 w-3.5" />}
                      tooltip="Edit Tag"
                      onClick={() => startEdit(t)}
                    />
                    <IconButton
                      label="Delete Tag"
                      variant="ghost"
                      size="sm"
                      icon={<Trash2 className="h-3.5 w-3.5" />}
                      tooltip="Delete Tag"
                      onClick={() => handleDelete(t.id, t.name)}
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
