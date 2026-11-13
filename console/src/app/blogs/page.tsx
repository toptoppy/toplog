'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { Blog } from '@/lib/types'
import {
  Globe,
  Plus,
  LogOut,
  ExternalLink,
  BookOpen,
  Sparkles,
  ArrowRight,
  Users as UsersIcon,
  Shield,
} from 'lucide-react'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Spinner } from '@astryxdesign/core/Spinner'
import { TextArea } from '@astryxdesign/core/TextArea'
import { TextInput } from '@astryxdesign/core/TextInput'

export default function BlogsPage() {
  const { user, loading: authLoading, logout } = useAuth()
  const router = useRouter()
  const [blogs, setBlogs] = useState<Blog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Create Modal state
  const [showModal, setShowModal] = useState(false)
  const [subdomain, setSubdomain] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [defaultLanguage, setDefaultLanguage] = useState('en')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login')
    }
  }, [user, authLoading, router])

  const fetchBlogs = async () => {
    try {
      const data = await api.blogs.list()
      setBlogs(data)
    } catch (err: any) {
      setError(err.message || 'Failed to load blogs')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (user) {
      fetchBlogs()
    }
  }, [user])

  const handleCreateBlog = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateError('')
    setCreating(true)

    try {
      const newBlog = await api.blogs.create({
        subdomain,
        title,
        description,
        defaultLanguage,
      })
      setShowModal(false)
      setSubdomain('')
      setTitle('')
      setDescription('')
      router.push(`/blogs/${newBlog.id}`)
    } catch (err: any) {
      setCreateError(err.message || 'Failed to create blog')
    } finally {
      setCreating(false)
    }
  }

  const getPublicUrl = (b: Blog) => {
    if (typeof window === 'undefined') return '#'
    if (b.customDomain) return `https://${b.customDomain}`
    const host = window.location.hostname
    const proto = window.location.protocol
    const parts = host.split('.')
    let base = 'localhost'
    if (parts.length > 1 && !host.endsWith('localhost')) {
      base = parts.slice(1).join('.')
    }
    return `${proto}//${b.subdomain}.${base}`
  }

  if (authLoading || (loading && !blogs.length)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fcfcfd]">
        <Spinner size="lg" label="Loading publications..." />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#fcfcfd] flex flex-col">
      {/* Sleek Top Navbar */}
      <header className="border-b border-zinc-200/80 bg-white/80 backdrop-blur-md sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-white font-bold text-sm shadow-sm ring-1 ring-zinc-700/60">
              <Sparkles className="h-4 w-4 text-blue-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-zinc-900 text-sm tracking-tight">TopLog</span>
                <span className="rounded-full bg-zinc-100 border border-zinc-200 px-2 py-0.5 text-[10px] font-mono font-medium text-zinc-600">
                  Studio
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user?.role === 'ADMIN' && (
              <Link
                href="/users"
                className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50/50 px-2.5 py-1.5 text-xs font-semibold text-purple-700 shadow-sm hover:bg-purple-100/60 transition"
              >
                <Shield className="h-3.5 w-3.5 text-purple-600" />
                <span>Manage Users</span>
              </Link>
            )}

            <div className="hidden sm:flex items-center gap-2 pl-3 pr-2 py-1 rounded-full bg-zinc-100/80 border border-zinc-200 text-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
              <span className="text-zinc-600 font-medium">{user?.name}</span>
              <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wide">
                ({user?.role || 'Admin'})
              </span>
            </div>
            <Button
              label="Sign Out"
              variant="ghost"
              size="sm"
              icon={<LogOut className="h-3.5 w-3.5" />}
              tooltip="Sign Out"
              onClick={logout}
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-6 py-10 flex-1 w-full">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Your Publications</h1>
            <p className="text-sm text-zinc-500 mt-1">
              Select a blog workspace to manage articles, localized variants, tags, and settings.
            </p>
          </div>
          <Button
            label="Create Blog"
            variant="primary"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => setShowModal(true)}
            className="self-start sm:self-auto"
          />
        </div>

        {error && <Banner status="error" title={error} dismissLabel="Dismiss blogs error" />}

        {blogs.length === 0 ? (
          <EmptyState
            icon={<Globe className="h-6 w-6" />}
            title="No blogs yet"
            description="Get started by provisioning your first publication namespace with multilingual support."
            actions={
              <Button
                label="Create Your First Blog"
                variant="primary"
                icon={<Plus className="h-4 w-4" />}
                onClick={() => setShowModal(true)}
              />
            }
          />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {blogs.map((b) => {
              const liveUrl = getPublicUrl(b)
              return (
                <Card key={b.id} padding={6} className="flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        variant="gray"
                        label={b.subdomain}
                        icon={<span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                      />
                      <span className="text-[10px] font-mono font-semibold uppercase text-zinc-400">
                        {b.defaultLanguage}
                      </span>
                    </div>

                    <h3 className="mt-4 text-base font-bold text-zinc-900 tracking-tight">
                      {b.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-zinc-500 line-clamp-2 leading-relaxed">
                      {b.description || 'No description configured for this blog.'}
                    </p>

                    {b.customDomain && (
                      <div className="mt-3 flex items-center gap-1.5 text-[11px] font-mono text-blue-600">
                        <Globe className="h-3 w-3" />
                        <span>{b.customDomain}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 pt-4 border-t border-zinc-100 flex items-center justify-between">
                    <Link
                      href={`/blogs/${b.id}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 hover:text-blue-600 transition"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-zinc-400" />
                      <span>Manage Studio</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                    <a
                      href={liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 text-zinc-400 hover:text-zinc-900 hover:border-zinc-300 transition"
                      title="Open Public Site"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </main>

      {/* Create Blog Modal */}
      <Dialog
        isOpen={showModal}
        onOpenChange={setShowModal}
        purpose="form"
        width={480}
      >
        <DialogHeader
          title="Create Publication"
          subtitle="Set up a new isolated multi-tenant blog instance."
          onOpenChange={setShowModal}
        />

        {createError && (
          <div className="mt-4">
            <Banner status="error" title={createError} dismissLabel="Dismiss create error" />
          </div>
        )}

        <form onSubmit={handleCreateBlog} className="mt-5 space-y-4">
          <TextInput
            label="Blog Title"
            value={title}
            onChange={(value) => {
              setTitle(value)
              if (!subdomain) {
                setSubdomain(
                  value
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-+|-+$/g, '')
                )
              }
            }}
            placeholder="My Engineering Journal"
            isRequired
            htmlName="title"
          />

          <TextInput
            label="Subdomain Slug"
            value={subdomain}
            onChange={(value) => setSubdomain(value.toLowerCase())}
            placeholder="engineering"
            isRequired
            htmlName="subdomain"
            description={`Your blog will live at ${subdomain || 'your-slug'}.localhost`}
          />

          <TextArea
            label="Description"
            value={description}
            onChange={setDescription}
            placeholder="Deep dives on backend systems, cloud infra, and web performance..."
            isOptional
            rows={2}
          />

          <TextInput
            label="Default Language Code"
            value={defaultLanguage}
            onChange={(value) => setDefaultLanguage(value.toLowerCase())}
            placeholder="en"
            isRequired
            htmlName="defaultLanguage"
            description="Two-letter language code, e.g. en"
            width={160}
          />

          <div className="mt-6 flex items-center justify-end gap-2.5 pt-4 border-t border-zinc-100">
            <Button label="Cancel" variant="ghost" onClick={() => setShowModal(false)} />
            <Button
              label="Create Publication"
              variant="primary"
              type="submit"
              isLoading={creating}
            />
          </div>
        </form>
      </Dialog>
    </div>
  )
}
