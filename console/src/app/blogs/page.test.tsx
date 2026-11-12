import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import BlogsPage from './page'
import { Blog, UserRole, User } from '@/lib/types'

const mockPush = vi.fn()
const mockReplace = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useParams: () => ({}),
  usePathname: () => '/blogs',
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
      list: vi.fn(),
      create: vi.fn(),
    },
  },
}))

import { api } from '@/lib/api'

const makeBlog = (overrides: Partial<Blog> = {}): Blog => ({
  id: 1,
  ownerId: 1,
  subdomain: 'engineering',
  customDomain: null,
  title: 'Engineering Journal',
  description: 'Deep dives on backend systems',
  defaultLanguage: 'en',
  themeName: 'default',
  accentColor: '#000000',
  fontFamily: 'sans',
  domainDnsStatus: 'UNVERIFIED',
  createdAt: '2026-01-01T00:00:00Z',
  ...overrides,
})

function setCurrentUser(role: UserRole | null) {
  mockUser =
    role === null
      ? null
      : { id: 1, name: 'Test Admin', email: 'admin@example.com', role }
}

describe('BlogsPage role-based use cases (admin + editor)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.blogs.list).mockResolvedValue([
      makeBlog(),
      makeBlog({ id: 2, subdomain: 'marketing', title: 'Marketing Blog', ownerId: 2 }),
    ])
    setCurrentUser('ADMIN')
  })

  it('renders the blog list for any authenticated user', async () => {
    render(<BlogsPage />)

    await waitFor(() => {
      expect(screen.getByText('Engineering Journal')).toBeInTheDocument()
      expect(screen.getByText('Marketing Blog')).toBeInTheDocument()
    })
  })

  it('shows the Manage Users link for ADMIN users', async () => {
    setCurrentUser('ADMIN')
    render(<BlogsPage />)

    await waitFor(() => {
      expect(screen.getByText('Manage Users')).toBeInTheDocument()
    })
  })

  it('hides the Manage Users link for EDITOR users', async () => {
    setCurrentUser('EDITOR')
    render(<BlogsPage />)

    await waitFor(() => {
      expect(screen.getByText('Engineering Journal')).toBeInTheDocument()
    })
    expect(screen.queryByText('Manage Users')).not.toBeInTheDocument()
  })

  it('shows the role chip with EDITOR for editor users', async () => {
    setCurrentUser('EDITOR')
    render(<BlogsPage />)

    await waitFor(() => {
      expect(screen.getByText(/EDITOR/i)).toBeInTheDocument()
    })
  })

  it('redirects unauthenticated visitors to login', async () => {
    setCurrentUser(null)
    render(<BlogsPage />)

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/login')
    })
  })
})
