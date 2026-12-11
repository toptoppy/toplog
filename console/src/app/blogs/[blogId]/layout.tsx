'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, usePathname, useRouter } from 'next/navigation'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { Blog } from '@/lib/types'
import ConsoleThemePicker from '@/components/theme/ConsoleThemePicker'
import StudioSearch from '@/components/StudioSearch'
import {
  FileText,
  Tag as TagIcon,
  Image as ImageIcon,
  Settings,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  LayoutDashboard,
  LogOut,
  Webhook as WebhookIcon,
  FileUp,
  Users,
  BarChart2,
  MessageSquare,
  Shield,
  Layers,
  Menu,
  Plus,
} from 'lucide-react'

export default function BlogLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const params = useParams()
  const blogId = Number(params.blogId)
  const pathname = usePathname()
  const router = useRouter()
  const { user, loading: authLoading, logout } = useAuth()
  const [blog, setBlog] = useState<Blog | null>(null)
  const [loading, setLoading] = useState(true)
  const [publicUrl, setPublicUrl] = useState('')
  const [openNavigation, setOpenNavigation] = useState(false)

  useEffect(() => {
    setOpenNavigation(false)
  }, [pathname])

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login')
    }
  }, [user, authLoading, router])

  useEffect(() => {
    if (blogId && user) {
      api.blogs
        .get(blogId)
        .then((b) => {
          setBlog(b)
          if (typeof window !== 'undefined') {
            if (b.customDomain) {
              setPublicUrl(`https://${b.customDomain}`)
            } else {
              const host = window.location.hostname
              const proto = window.location.protocol
              const parts = host.split('.')
              let base = 'localhost'
              if (parts.length > 1 && !host.endsWith('localhost')) {
                base = parts.slice(1).join('.')
              }
              setPublicUrl(`${proto}//${b.subdomain}.${base}`)
            }
          }
        })
        .catch((err) => console.error('Failed to load blog', err))
        .finally(() => setLoading(false))
    }
  }, [blogId, user])

  const navSections = [
    {
      title: 'Content',
      items: [
        { label: 'Overview', href: `/blogs/${blogId}`, icon: LayoutDashboard, exact: true },
        { label: 'Posts', href: `/blogs/${blogId}/posts`, icon: FileText, exact: false },
        { label: 'Media', href: `/blogs/${blogId}/media`, icon: ImageIcon, exact: false },
        { label: 'Tags', href: `/blogs/${blogId}/tags`, icon: TagIcon, exact: false },
        { label: 'Comments', href: `/blogs/${blogId}/comments`, icon: MessageSquare, exact: false },
      ],
    },
    {
      title: 'Growth',
      items: [
        { label: 'Analytics', href: `/blogs/${blogId}/analytics`, icon: BarChart2, exact: false },
        { label: 'Subscribers', href: `/blogs/${blogId}/subscribers`, icon: Users, exact: false },
        { label: 'Webhooks', href: `/blogs/${blogId}/webhooks`, icon: WebhookIcon, exact: false },
      ],
    },
    {
      title: 'System',
      items: [
        { label: 'Team', href: `/blogs/${blogId}/team`, icon: Shield, exact: false },
        { label: 'Import', href: `/blogs/${blogId}/import`, icon: FileUp, exact: false },
        { label: 'Settings', href: `/blogs/${blogId}/settings`, icon: Settings, exact: false },
        ...(user?.role === 'ADMIN'
          ? [{ label: 'Platform Users', href: '/users', icon: Users, exact: false }]
          : []),
      ],
    },
  ]

  const allNavItems = navSections.flatMap((s) => s.items)
  const activeNavItem = allNavItems.find((item) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href)
  )
  const isEditingPost = pathname.includes('/posts/') && pathname !== `/blogs/${blogId}/posts/new`
  const isNewPost = pathname === `/blogs/${blogId}/posts/new`

  if (authLoading || (loading && !blog)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-console-paper">
        <div role="status" className="flex flex-col items-center gap-3">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-console-line border-t-console-accent motion-reduce:animate-none" />
          <span className="text-sm text-console-muted">Loading TopLog Studio…</span>
        </div>
      </div>
    )
  }

  return (
      <div className="console-shell min-h-dvh bg-console-paper lg:flex">
      <div className="border-b border-console-line bg-console-panel px-4 py-2 lg:hidden">
        <button
          type="button"
          aria-expanded={openNavigation}
          aria-controls="blog-navigation"
          onClick={() => setOpenNavigation((open) => !open)}
          className="inline-flex min-h-9 items-center gap-2 rounded-element border border-console-line px-3 text-sm font-medium"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
          Menu
        </button>
      </div>
      <aside id="blog-navigation" className={`${openNavigation ? 'block' : 'hidden'} border-b border-console-line bg-console-panel lg:sticky lg:top-0 lg:block lg:h-dvh lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r`}>
        <div className="flex flex-col h-full overflow-y-auto">
          {/* Brand Header */}
          <div className="border-b border-console-line p-4">
            <div className="flex items-center justify-between mb-3">
              <Link
                href="/blogs"
                className="flex items-center gap-2 text-sm font-medium text-console-muted hover:text-console-accent"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>All blogs</span>
              </Link>
            </div>

            {/* Current Active Tenant Card */}
            <div className="rounded-element border border-console-line p-3">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-inner bg-console-selection text-sm font-semibold text-console-accent" aria-hidden="true">
                  {blog?.title?.charAt(0).toUpperCase() || 'T'}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-semibold text-console-ink">
                    {blog?.title}
                  </h2>
                  {publicUrl && (
                    <a
                      href={publicUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 flex items-center gap-1 text-sm text-console-muted hover:text-console-accent"
                    >
                      <span className="truncate">{blog?.subdomain}</span>
                      <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Nav Sections */}
          <nav className="flex-1 space-y-5 p-3" aria-label="Blog navigation">
            {navSections.map((section) => (
              <div key={section.title}>
                <div className="mb-2 px-3 text-sm font-medium text-console-muted">
                  {section.title}
                </div>
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const active = item.exact
                      ? pathname === item.href
                      : pathname === item.href || (item.href !== `/blogs/${blogId}` && pathname.startsWith(item.href))
                    const Icon = item.icon
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={pathname === item.href ? 'page' : undefined}
                        onClick={() => setOpenNavigation(false)}
                        className={`flex min-h-9 items-center gap-3 rounded-element px-3 py-2 text-sm transition-colors ${
                          active
                            ? 'bg-console-selection font-semibold text-console-accent'
                            : 'text-console-ink hover:bg-console-paper'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                        <span>{item.label}</span>
                      </Link>
                    )
                  })}
                </div>
              </div>
            ))}
          </nav>

          {/* User Profile Footer */}
          <div className="border-t border-console-line p-3">
            <div className="flex items-center justify-between rounded-element p-2">
              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-console-paper text-sm font-medium text-console-ink">
                  {user?.name?.charAt(0).toUpperCase() || 'U'}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-console-ink">
                    {user?.name}
                  </p>
                  <span className="text-sm text-console-muted">
                    {user?.role || 'Admin'}
                  </span>
                </div>
              </div>
              <button
                onClick={logout}
                aria-label="Sign out"
                className="flex h-9 w-9 items-center justify-center rounded-inner text-console-muted hover:bg-console-paper hover:text-red-700"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Canvas with Astryx App Shell Top Navigation */}
      <main className="flex min-h-screen min-w-0 flex-1 flex-col">
        {/* Astryx Top Header Navigation Bar */}
        <header className="sticky top-0 z-10 flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-console-line bg-console-panel px-4 py-2 sm:px-8">
          {/* Breadcrumbs */}
          <nav aria-label="Breadcrumbs" className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
            <Link
              href="/blogs"
              className="font-medium text-console-muted transition-colors hover:text-console-ink"
            >
              Blogs
            </Link>
            <ChevronRight className="h-3 w-3 shrink-0 text-console-muted" />
            <Link
              href={`/blogs/${blogId}`}
              className="max-w-[10rem] truncate font-medium text-console-muted hover:text-console-ink"
            >
              {blog?.title || 'Blog'}
            </Link>
            {activeNavItem && activeNavItem.label !== 'Overview' && (
              <>
                <ChevronRight className="h-3 w-3 shrink-0 text-console-muted" />
                <Link
                  href={activeNavItem.href}
                  className={`font-semibold ${
                    isEditingPost || isNewPost
                      ? 'text-console-muted hover:text-console-ink'
                      : 'text-console-ink'
                  }`}
                >
                  {activeNavItem.label}
                </Link>
              </>
            )}
            {isNewPost && (
              <>
                <ChevronRight className="h-3 w-3 shrink-0 text-console-muted" />
                <span className="font-semibold text-console-ink">New Post</span>
              </>
            )}
            {isEditingPost && (
              <>
                <ChevronRight className="h-3 w-3 shrink-0 text-console-muted" />
                <span className="font-semibold text-console-ink">Editor</span>
              </>
            )}
          </nav>

          {/* Quick Header Actions */}
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <StudioSearch key={blogId} blogId={blogId} destinations={[...allNavItems, { label: 'New post', href: `/blogs/${blogId}/posts/new` }]} />
            <ConsoleThemePicker />
            {publicUrl && (
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden min-h-9 items-center gap-1.5 rounded-element border border-console-line bg-console-panel px-3 text-sm font-medium text-console-muted transition-colors hover:border-console-accent hover:text-console-ink"
              >
                <span>Visit Site</span>
                <ExternalLink className="size-4 text-console-muted" />
              </a>
            )}
            {pathname !== `/blogs/${blogId}/posts` && !isNewPost && (
              <Link
                href={`/blogs/${blogId}/posts/new`}
                className="inline-flex min-h-9 items-center gap-2 rounded-element bg-console-accent px-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-900"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New post</span>
              </Link>
            )}
          </div>
        </header>

        <div className="flex-1">
          {children}
        </div>
      </main>
    </div>
  )
}
