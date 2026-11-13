import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import TeamPage from './page'
import { Blog, BlogMember, BlogInvite, TeamOverview } from '@/lib/types'

const mockParams = { blogId: '1' }

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useParams: () => mockParams,
  usePathname: () => '/blogs/1/team',
}))

vi.mock('@/lib/api', () => ({
  api: {
    blogs: { get: vi.fn() },
    team: {
      getOverview: vi.fn(),
      invite: vi.fn(),
      updateRole: vi.fn(),
      removeMember: vi.fn(),
      revokeInvite: vi.fn(),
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
} as unknown as Blog

const makeMember = (overrides: Partial<BlogMember>): BlogMember => ({
  id: 1,
  blogId: 1,
  userId: 1,
  email: 'owner@example.com',
  name: 'Blog Owner',
  role: 'ADMIN',
  createdAt: '2026-01-01T00:00:00Z',
  ...overrides,
})

const makeInvite = (overrides: Partial<BlogInvite>): BlogInvite => ({
  id: 10,
  blogId: 1,
  email: 'pending@example.com',
  role: 'AUTHOR',
  token: 'invite-token-123',
  expiresAt: '2026-12-31T00:00:00Z',
  createdAt: '2026-11-01T00:00:00Z',
  ...overrides,
})

const overview = (members: BlogMember[], pendingInvites: BlogInvite[] = []): TeamOverview => ({
  members,
  pendingInvites,
})

describe('TeamPage use cases (admin + editor roles)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.blogs.get).mockResolvedValue(sampleBlog)
    vi.mocked(api.team.getOverview).mockResolvedValue(
      overview([
        makeMember({}),
        makeMember({
          id: 2,
          userId: 2,
          email: 'editor@example.com',
          name: 'Team Editor',
          role: 'EDITOR',
        }),
      ])
    )
  })

  it('renders active team members with their roles', async () => {
    render(<TeamPage />)

    await waitFor(() => {
      expect(screen.getByText('Blog Owner')).toBeInTheDocument()
      expect(screen.getByText('Team Editor')).toBeInTheDocument()
    })
    expect(screen.getByText(/Active Team \(2\)/)).toBeInTheDocument()
  })

  it('marks the primary owner and prevents changing their role', async () => {
    render(<TeamPage />)

    await waitFor(() => {
      expect(screen.getByText('PRIMARY OWNER')).toBeInTheDocument()
    })
    // Owner shows a static ADMIN badge; only the non-owner member has a role <select>
    expect(screen.getAllByText('ADMIN').length).toBeGreaterThan(0)
    const roleSelects = screen.getAllByRole('combobox')
    expect(roleSelects).toHaveLength(1)
  })

  it('allows promoting a member from EDITOR to ADMIN via the role select', async () => {
    vi.mocked(api.team.updateRole).mockResolvedValue({} as never)
    vi.mocked(api.team.getOverview)
      .mockResolvedValueOnce(
        overview([
          makeMember({}),
          makeMember({
            id: 2,
            userId: 2,
            email: 'editor@example.com',
            name: 'Team Editor',
            role: 'EDITOR',
          }),
        ])
      )
      .mockResolvedValue(
        overview([
          makeMember({}),
          makeMember({
            id: 2,
            userId: 2,
            email: 'editor@example.com',
            name: 'Team Editor',
            role: 'ADMIN',
          }),
        ])
      )

    render(<TeamPage />)

    const roleSelect = (await screen.findByRole('combobox')) as HTMLSelectElement
    expect(roleSelect.value).toBe('EDITOR')
    fireEvent.change(roleSelect, { target: { value: 'ADMIN' } })

    await waitFor(() => {
      expect(api.team.updateRole).toHaveBeenCalledWith(1, 2, 'ADMIN')
      expect(screen.getByText('Member role updated successfully')).toBeInTheDocument()
    })
  })

  it('allows demoting a member to AUTHOR via the role select', async () => {
    vi.mocked(api.team.updateRole).mockResolvedValue({} as never)

    render(<TeamPage />)

    const roleSelect = (await screen.findByRole('combobox')) as HTMLSelectElement
    expect(roleSelect.value).toBe('EDITOR')
    fireEvent.change(roleSelect, { target: { value: 'AUTHOR' } })

    await waitFor(() => {
      expect(api.team.updateRole).toHaveBeenCalledWith(1, 2, 'AUTHOR')
    })
  })

  it('removes a non-owner member after confirmation', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.mocked(api.team.removeMember).mockResolvedValue({} as never)

    render(<TeamPage />)

    await waitFor(() => {
      expect(screen.getByText('Team Editor')).toBeInTheDocument()
    })

    const removeButtons = screen.getAllByRole('button', { name: 'Remove member' })
    fireEvent.click(removeButtons[0])

    await waitFor(() => {
      expect(api.team.removeMember).toHaveBeenCalledWith(1, 2)
      expect(screen.getByText('Member removed successfully')).toBeInTheDocument()
    })
    expect(window.confirm).toHaveBeenCalledWith(
      expect.stringContaining('Team Editor')
    )
  })

  it('does not remove a member when confirmation is declined', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)

    render(<TeamPage />)

    await waitFor(() => {
      expect(screen.getByText('Team Editor')).toBeInTheDocument()
    })

    const removeButtons = screen.getAllByRole('button', { name: 'Remove member' })
    fireEvent.click(removeButtons[0])

    expect(api.team.removeMember).not.toHaveBeenCalled()
  })

  it('opens the invite modal with AUTHOR as the default role', async () => {
    render(<TeamPage />)

    const inviteButton = await screen.findByRole('button', { name: /invite member/i })
    fireEvent.click(inviteButton)

    expect(screen.getByText('Invite Team Member')).toBeInTheDocument()
    const dialog = screen.getByText('Invite Team Member').closest('dialog') as HTMLElement
    const roleSelect = within(dialog).getByRole('combobox') as HTMLSelectElement
    expect(roleSelect.value).toBe('AUTHOR') // default role
  })

  it('invites a member with the EDITOR role', async () => {
    vi.mocked(api.team.invite).mockResolvedValue(
      makeInvite({ email: 'new-editor@example.com', role: 'EDITOR', token: 'tok-999' })
    )

    render(<TeamPage />)

    const inviteButton = await screen.findByRole('button', { name: /invite member/i })
    fireEvent.click(inviteButton)

    const dialog = screen.getByText('Invite Team Member').closest('dialog') as HTMLElement

    fireEvent.change(screen.getByPlaceholderText('teammate@company.com'), {
      target: { value: 'new-editor@example.com' },
    })
    fireEvent.change(within(dialog).getByRole('combobox'), {
      target: { value: 'EDITOR' },
    })
    fireEvent.click(screen.getByRole('button', { name: /generate invite/i }))

    await waitFor(() => {
      expect(api.team.invite).toHaveBeenCalledWith(1, {
        email: 'new-editor@example.com',
        role: 'EDITOR',
      })
      expect(screen.getByText(/Invitation created for new-editor@example.com/i)).toBeInTheDocument()
    })
  })

  it('shows the invite token after a successful invitation', async () => {
    vi.mocked(api.team.invite).mockResolvedValue(
      makeInvite({ email: 'new-author@example.com', role: 'AUTHOR', token: 'tok-abc' })
    )

    render(<TeamPage />)

    const inviteButton = await screen.findByRole('button', { name: /invite member/i })
    fireEvent.click(inviteButton)

    fireEvent.change(screen.getByPlaceholderText('teammate@company.com'), {
      target: { value: 'new-author@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: /generate invite/i }))

    await waitFor(() => {
      expect(api.team.invite).toHaveBeenCalledWith(1, {
        email: 'new-author@example.com',
        role: 'AUTHOR',
      })
      expect(screen.getByDisplayValue('tok-abc')).toBeInTheDocument()
    })
  })

  it('renders pending invitations with their roles and expiry', async () => {
    vi.mocked(api.team.getOverview).mockResolvedValue(
      overview(
        [makeMember({})],
        [
          makeInvite({ role: 'EDITOR' }),
          makeInvite({ id: 11, email: 'author2@example.com', role: 'AUTHOR' }),
        ]
      )
    )

    render(<TeamPage />)

    await waitFor(() => {
      expect(screen.getByText('pending@example.com')).toBeInTheDocument()
      expect(screen.getByText('author2@example.com')).toBeInTheDocument()
      expect(screen.getByText(/Pending Invitations \(2\)/)).toBeInTheDocument()
    })
  })

  it('revokes a pending invitation', async () => {
    vi.mocked(api.team.getOverview).mockResolvedValue(
      overview([makeMember({})], [makeInvite({})])
    )
    vi.mocked(api.team.revokeInvite).mockResolvedValue({ success: true })

    render(<TeamPage />)

    await waitFor(() => {
      expect(screen.getByText('pending@example.com')).toBeInTheDocument()
    })

    const revokeButtons = screen.getAllByRole('button', { name: 'Revoke invitation' })
    fireEvent.click(revokeButtons[0])

    await waitFor(() => {
      expect(api.team.revokeInvite).toHaveBeenCalledWith(1, 10)
      expect(screen.getByText('Invitation revoked')).toBeInTheDocument()
    })
  })

  it('surfaces an error message when the invite fails', async () => {
    vi.mocked(api.team.invite).mockRejectedValue(new Error('Email already invited'))

    render(<TeamPage />)

    const inviteButton = await screen.findByRole('button', { name: /invite member/i })
    fireEvent.click(inviteButton)

    fireEvent.change(screen.getByPlaceholderText('teammate@company.com'), {
      target: { value: 'pending@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: /generate invite/i }))

    await waitFor(() => {
      expect(screen.getByText('Email already invited')).toBeInTheDocument()
    })
  })
})
