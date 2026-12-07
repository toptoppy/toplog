import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import UsersPage from './page'
import { api } from '@/lib/api'
import type { UserRole } from '@/lib/types'

// Mock next/navigation
const mockPush = vi.fn()
const mockReplace = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
  useParams: () => ({}),
  usePathname: () => '/users',
}))

// Mock useAuth
let mockUser: { id: number; name: string; email: string; role: UserRole } = {
  id: 1,
  name: 'Platform Admin',
  email: 'admin@example.com',
  role: 'ADMIN',
}

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    user: mockUser,
    loading: false,
    logout: vi.fn(),
  }),
}))

function setCurrentUser(role: 'ADMIN' | 'EDITOR' | 'AUTHOR') {
  mockUser = {
    id: 1,
    name: 'Platform Admin',
    email: 'admin@example.com',
    role,
  }
}

// Mock API
vi.mock('@/lib/api', () => ({
  api: {
    users: {
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      resetPassword: vi.fn(),
      delete: vi.fn(),
    },
  },
}))

const sampleUsers = [
  {
    id: 1,
    name: 'Platform Admin',
    email: 'admin@example.com',
    role: 'ADMIN' as const,
    ownedBlogsCount: 2,
    memberBlogsCount: 2,
    createdAt: '2026-01-01T00:00:00Z',
  },
    {
      id: 2,
      name: 'Second Admin',
      email: 'second-admin@example.com',
      role: 'ADMIN' as const,
      ownedBlogsCount: 1,
      memberBlogsCount: 1,
      createdAt: '2026-01-02T00:00:00Z',
    },
    {
      id: 3,
      name: 'Regular Author',
      email: 'author@example.com',
      role: 'AUTHOR' as const,
      ownedBlogsCount: 0,
      memberBlogsCount: 1,
      createdAt: '2026-01-03T00:00:00Z',
    },
  ]

describe('UsersPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.users.list).mockResolvedValue(sampleUsers)
  })

  it('renders metric cards and user table correctly', async () => {
    render(<UsersPage />)

    await waitFor(() => {
      expect(screen.getByText('Platform Users')).toBeInTheDocument()
      expect(screen.getByText('Platform Admin')).toBeInTheDocument()
      expect(screen.getByText('Second Admin')).toBeInTheDocument()
      expect(screen.getByText('Regular Author')).toBeInTheDocument()
    })

    // Metric counts
    expect(screen.getByText('3')).toBeInTheDocument() // Total Users
  })

  it('disables delete button for current user (self-deletion guard)', async () => {
    render(<UsersPage />)

    await waitFor(() => {
      // Astryx Badge label may be split across nested spans
      expect(
        screen.getByText((content, element) =>
          !!element && element.textContent === 'YOU' &&
          !Array.from(element.children).some((c) => c.textContent === 'YOU')
        )
      ).toBeInTheDocument()
    })

    // Row action IconButtons expose their label as accessible name
    const deleteButtons = screen.getAllByRole('button', {
      name: /remove user \/ admin|cannot delete/i,
    })
    // First user is id: 1 (current user), button must be disabled.
    // Astryx disables via aria-disabled instead of native disabled.
    expect(deleteButtons[0]).toHaveAttribute('aria-disabled', 'true')
  })

  it('filters users when search term is entered', async () => {
    render(<UsersPage />)

    await waitFor(() => {
      expect(screen.getByText('Second Admin')).toBeInTheDocument()
    })

    const searchInput = screen.getByPlaceholderText(/search by name or email/i)
    fireEvent.change(searchInput, { target: { value: 'author' } })

    expect(screen.getByText('Regular Author')).toBeInTheDocument()
    expect(screen.queryByText('Second Admin')).not.toBeInTheDocument()
  })

  it('opens delete modal for another admin and verifies security prompt', async () => {
    render(<UsersPage />)

    await waitFor(() => {
      expect(screen.getByText('Second Admin')).toBeInTheDocument()
    })

    // Click delete on Second Admin (index 1); the self button is disabled
    const deleteButtons = screen.getAllByRole('button', { name: 'Remove User / Admin' })
    fireEvent.click(deleteButtons[0]) // First enabled delete button corresponds to Second Admin

    // Verify modal appears with security warning
    expect(screen.getByText('Remove Platform Administrator')).toBeInTheDocument()
    expect(screen.getByText(/You are removing a/i)).toBeInTheDocument()
    expect(screen.getByText(/Publication Ownership Transfer/i)).toBeInTheDocument()

    // Permanently Delete button should be disabled until email is typed.
    // Astryx disables via aria-disabled instead of native disabled.
    const confirmDeleteBtn = screen.getByRole('button', { name: /permanently delete user/i })
    expect(confirmDeleteBtn).toHaveAttribute('aria-disabled', 'true')

    // Type matching confirmation email
    const emailInput = screen.getByPlaceholderText(/type email address here/i)
    fireEvent.change(emailInput, { target: { value: 'second-admin@example.com' } })

    expect(confirmDeleteBtn).not.toHaveAttribute('aria-disabled', 'true')
  })
})

describe('UsersPage admin + editor role use cases', () => {
  const usersWithEditor = [
    ...sampleUsers,
    {
      id: 4,
      name: 'Content Editor',
      email: 'editor@example.com',
      role: 'EDITOR' as const,
      ownedBlogsCount: 0,
      memberBlogsCount: 2,
      createdAt: '2026-01-04T00:00:00Z',
    },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.users.list).mockResolvedValue(usersWithEditor)
    setCurrentUser('ADMIN')
  })

  it('renders EDITOR badges and editor metrics', async () => {
    render(<UsersPage />)

    await waitFor(() => {
      expect(screen.getAllByText('Content Editor').length).toBeGreaterThan(0)
      expect(screen.getAllByText('EDITOR').length).toBeGreaterThan(0)
      expect(screen.getAllByText('1').length).toBeGreaterThan(0) // Editors metric
    })
  })

  it('filters by the EDITOR role chip', async () => {
    render(<UsersPage />)

    await waitFor(() => {
      expect(screen.getByText('Content Editor')).toBeInTheDocument()
    })

    // Role filter is an Astryx SegmentedControl (radio group)
    fireEvent.click(screen.getByRole('radio', { name: 'EDITOR' }))

    expect(screen.getByText('Content Editor')).toBeInTheDocument()
    expect(screen.queryByText('Regular Author')).not.toBeInTheDocument()
    expect(screen.queryByText('Platform Admin')).not.toBeInTheDocument()
  })

  it('filters by the ADMIN role chip', async () => {
    render(<UsersPage />)

    await waitFor(() => {
      expect(screen.getByText('Content Editor')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('radio', { name: 'ADMIN' }))

    expect(screen.getByText('Second Admin')).toBeInTheDocument()
    expect(screen.queryByText('Content Editor')).not.toBeInTheDocument()
    expect(screen.queryByText('Regular Author')).not.toBeInTheDocument()
  })

  it('shows "All Roles" filter reset behaviour', async () => {
    render(<UsersPage />)

    await waitFor(() => {
      expect(screen.getByText('Content Editor')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('radio', { name: 'AUTHOR' }))
    expect(screen.queryByText('Second Admin')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: /all roles/i }))
    expect(screen.getByText('Second Admin')).toBeInTheDocument()
    expect(screen.getByText('Regular Author')).toBeInTheDocument()
  })

  it('disables the delete button for the sole administrator', async () => {
    vi.mocked(api.users.list).mockResolvedValue([sampleUsers[0]])

    render(<UsersPage />)

    await waitFor(() => {
      expect(screen.getByText('Platform Admin')).toBeInTheDocument()
    })

    // The sole admin (self) must not be deletable
    expect(
      screen.getByRole('button', { name: 'You cannot delete your own account' })
    ).toBeInTheDocument()
  })

  it('creates a platform user with the EDITOR role', async () => {
    vi.mocked(api.users.create).mockResolvedValue({ id: 5 } as never)

    render(<UsersPage />)

    await waitFor(() => {
      expect(screen.getByText('Content Editor')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /create user/i }))
    expect(screen.getByText('Create Platform User')).toBeInTheDocument()

    const dialog = screen.getByText('Create Platform User').closest('dialog') as HTMLElement
    const nameInputs = dialog.querySelectorAll('input[type="text"]')
    fireEvent.change(nameInputs[0], { target: { value: 'New Editor' } })
    fireEvent.change(dialog.querySelector('input[type="email"]') as HTMLInputElement, {
      target: { value: 'new-editor@example.com' },
    })
    fireEvent.change(dialog.querySelector('input[type="password"]') as HTMLInputElement, {
      target: { value: 'supersecret1' },
    })
    const roleSelect = dialog.querySelector('select') as HTMLSelectElement
    expect(roleSelect.value).toBe('AUTHOR') // default role
    fireEvent.change(roleSelect, { target: { value: 'EDITOR' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /^Create User$/ }))

    await waitFor(() => {
      expect(api.users.create).toHaveBeenCalledWith({
        name: 'New Editor',
        email: 'new-editor@example.com',
        password: 'supersecret1',
        role: 'EDITOR',
      })
    })
  })

  it('creates a platform user with the ADMIN role', async () => {
    vi.mocked(api.users.create).mockResolvedValue({ id: 6 } as never)

    render(<UsersPage />)

    await waitFor(() => {
      expect(screen.getByText('Content Editor')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /create user/i }))
    const dialog = screen.getByText('Create Platform User').closest('dialog') as HTMLElement
    const nameInputs = dialog.querySelectorAll('input[type="text"]')
    fireEvent.change(nameInputs[0], { target: { value: 'Co Admin' } })
    fireEvent.change(dialog.querySelector('input[type="email"]') as HTMLInputElement, {
      target: { value: 'co-admin@example.com' },
    })
    fireEvent.change(dialog.querySelector('input[type="password"]') as HTMLInputElement, {
      target: { value: 'supersecret1' },
    })
    const roleSelect = dialog.querySelector('select') as HTMLSelectElement
    fireEvent.change(roleSelect, { target: { value: 'ADMIN' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /^Create User$/ }))

    await waitFor(() => {
      expect(api.users.create).toHaveBeenCalledWith({
        name: 'Co Admin',
        email: 'co-admin@example.com',
        password: 'supersecret1',
        role: 'ADMIN',
      })
    })
  })

  it('promotes an AUTHOR to EDITOR via the edit modal', async () => {
    vi.mocked(api.users.update).mockResolvedValue({} as never)

    render(<UsersPage />)

    await waitFor(() => {
      expect(screen.getByText('Regular Author')).toBeInTheDocument()
    })

    // Click edit on Regular Author (third row)
    const editButtons = screen.getAllByRole('button', { name: 'Edit User' })
    fireEvent.click(editButtons[2])

    expect(screen.getByText(/Edit User: Regular Author/i)).toBeInTheDocument()
    const dialog = screen
      .getByText(/Edit User: Regular Author/i)
      .closest('dialog') as HTMLElement
    const roleSelect = dialog.querySelector('select') as HTMLSelectElement
    expect(roleSelect.value).toBe('AUTHOR')
    fireEvent.change(roleSelect, { target: { value: 'EDITOR' } })
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

    await waitFor(() => {
      expect(api.users.update).toHaveBeenCalledWith(
        3,
        expect.objectContaining({ role: 'EDITOR' })
      )
    })
  })

  it('prevents demoting the last remaining platform administrator', async () => {
    vi.mocked(api.users.list).mockResolvedValue([sampleUsers[0]])

    render(<UsersPage />)

    await waitFor(() => {
      expect(screen.getByText('Platform Admin')).toBeInTheDocument()
    })

    const editButtons = screen.getAllByRole('button', { name: 'Edit User' })
    fireEvent.click(editButtons[0])

    expect(
      screen.getByText(/Cannot demote the last remaining platform administrator/i)
    ).toBeInTheDocument()
    const dialog = screen
      .getByText(/Cannot demote the last remaining platform administrator/i)
      .closest('dialog') as HTMLElement
    expect(dialog.querySelector('select')).toBeDisabled()
  })
})
