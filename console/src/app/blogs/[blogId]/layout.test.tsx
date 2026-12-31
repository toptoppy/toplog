import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import BlogLayout from './layout'
import { User, UserRole } from '@/lib/types'

const mockReplace = vi.fn()
let mockPathname = '/blogs/1'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace, push: vi.fn() }),
  useParams: () => ({ blogId: '1' }),
  usePathname: () => mockPathname,
}))

let mockUser: User | null = {
  id: 1,
  name: 'Test Admin',
  email: 'admin@example.com',
  role: 'ADMIN' as UserRole,
}

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    user: mockUser,
    loading: false,
    logout: vi.fn(),
  }),
}))

vi.mock('@/lib/api', () => ({
  api: {
    blogs: {
      get: vi.fn(),
    },
    posts: {
      list: vi.fn(),
    },
  },
}))

import { api } from '@/lib/api'

const sampleBlog = {
  id: 1,
  ownerId: 1,
  subdomain: 'engineering',
  customDomain: null,
  title: 'Engineering Journal',
  description: 'Deep dives',
  defaultLanguage: 'en',
  themeName: 'default',
  accentColor: '#000000',
  fontFamily: 'sans',
  domainDnsStatus: 'UNVERIFIED' as const,
  createdAt: '2026-01-01T00:00:00Z',
}

function setCurrentUser(role: UserRole | null) {
  mockUser =
    role === null
      ? null
      : {
          id: 1,
          name: 'Test Admin',
          email: 'admin@example.com',
          role,
        }
}

describe('BlogLayout role-based use cases (admin + editor)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.blogs.get).mockResolvedValue(sampleBlog as never)
    mockPathname = '/blogs/1'
    setCurrentUser('ADMIN')
  })

  const renderLayout = () =>
    render(
      <BlogLayout>
        <div data-testid="page-content">Page Body</div>
      </BlogLayout>
    )

  it('renders the shell with tenant card and page content', async () => {
    renderLayout()

    await waitFor(() => {
      expect(screen.getAllByText('Engineering Journal').length).toBeGreaterThan(0)
    })
    expect(screen.getByText('Page Body')).toBeInTheDocument()
  })

  it('shows the Platform Users nav item for ADMIN users', async () => {
    setCurrentUser('ADMIN')
    renderLayout()

    await waitFor(() => {
      expect(screen.getByText('Platform Users')).toBeInTheDocument()
    })
  })

  it('opens Studio search from the keyboard and finds a translated draft', async () => {
    vi.mocked(api.posts.list).mockResolvedValue([{
      id: 24,
      variants: [{ title: 'บันทึกภาคสนาม', slug: 'field-notes', languageCode: 'th', status: 'DRAFT' }],
    }] as Awaited<ReturnType<typeof api.posts.list>>)
    renderLayout()
    await screen.findByRole('button', { name: 'Search Studio' })

    await waitFor(() => {
      if (!screen.queryByRole('searchbox')) {
        fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
      }
      expect(screen.getByRole('searchbox')).toBeInTheDocument()
    })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'บันทึก' } })

    const result = await screen.findByRole('link', { name: /บันทึกภาคสนาม/ })
    expect(result).toHaveAttribute('href', '/blogs/1/posts/24?lang=th')
    expect(api.posts.list).toHaveBeenCalledWith(1)
  })

  it('hides the Platform Users nav item for EDITOR users', async () => {
    setCurrentUser('EDITOR')
    renderLayout()

    await waitFor(() => {
      expect(screen.getAllByText('Engineering Journal').length).toBeGreaterThan(0)
    })
    expect(screen.queryByText('Platform Users')).not.toBeInTheDocument()
  })

  it('hides the Platform Users nav item for AUTHOR users', async () => {
    setCurrentUser('AUTHOR')
    renderLayout()

    await waitFor(() => {
      expect(screen.getAllByText('Engineering Journal').length).toBeGreaterThan(0)
    })
    expect(screen.queryByText('Platform Users')).not.toBeInTheDocument()
  })

  it('displays the ADMIN role label in the user footer', async () => {
    setCurrentUser('ADMIN')
    renderLayout()

    await waitFor(() => {
      expect(screen.getByText('ADMIN')).toBeInTheDocument()
    })
  })

  it('displays the EDITOR role label in the user footer', async () => {
    setCurrentUser('EDITOR')
    renderLayout()

    await waitFor(() => {
      expect(screen.getByText('EDITOR')).toBeInTheDocument()
    })
  })

  it('shows the public site link for the blog subdomain', async () => {
    renderLayout()

    await waitFor(() => {
      expect(screen.getByText('engineering')).toBeInTheDocument()
    })
  })

  it('uses sentence case and the shell icon scale in the new-post breadcrumb', async () => {
    mockPathname = '/blogs/1/posts/new'
    renderLayout()

    expect(await screen.findByText('New post', { exact: true })).toBeInTheDocument()
    expect(screen.queryByText('New Post', { exact: true })).not.toBeInTheDocument()

    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumbs' })
    for (const icon of breadcrumb.querySelectorAll('svg')) {
      expect(icon).toHaveClass('h-4', 'w-4')
      expect(icon).toHaveAttribute('stroke-width', '1.5')
    }

    const shellIcons = [
      screen.getByRole('button', { name: 'Menu' }).querySelector('svg'),
      screen.getByRole('link', { name: 'All blogs' }).querySelector('svg'),
      screen.getByText('engineering').closest('a')?.querySelector('svg'),
      screen.getByRole('button', { name: 'Search Studio' }).querySelector('svg'),
    ]
    for (const icon of shellIcons) {
      expect(icon).not.toBeNull()
      expect(icon).toHaveClass('h-4', 'w-4')
      expect(icon).toHaveAttribute('stroke-width', '1.5')
    }
  })

  it('redirects to login when the user is not authenticated', async () => {
    setCurrentUser(null)
    renderLayout()

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/login')
    })
  })
})
