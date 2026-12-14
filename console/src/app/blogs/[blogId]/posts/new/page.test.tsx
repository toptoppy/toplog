import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newPostDraftStorageKey, postStudioDraftStorageKey, readLocalDraft, type RecoveryDraft } from '@/lib/studio-draft'
import type { PostVariant } from '@/lib/types'
import NewPostPage from './page'

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  updateVariant: vi.fn(),
  push: vi.fn(),
  editorChange: null as ((html: string, json: string) => void) | null,
  tagCatalog: [] as Array<{ id: number; blogId: number; name: string; slug: string; color: string | null }>,
}))

vi.mock('next/navigation', () => ({
  useParams: () => ({ blogId: '1' }),
  useRouter: () => ({ push: mocks.push }),
}))
vi.mock('@/lib/auth-context', () => ({ useAuth: () => ({ user: { id: 5 }, loading: false }) }))
vi.mock('@/lib/api', () => ({
  ApiError: Error,
  api: {
    blogs: { get: async () => ({ defaultLanguage: 'en', memberRole: 'EDITOR', subdomain: 'fixture' }) },
    posts: { create: mocks.create, updateVariant: mocks.updateVariant },
    tags: { list: async () => mocks.tagCatalog },
  },
}))
vi.mock('@/components/editor/TipTapEditor', () => ({
  default: ({ onChange }: { onChange: (html: string, json: string) => void }) => {
    mocks.editorChange = onChange
    return null
  },
}))

const initialVariant: PostVariant = {
  id: 4, postId: 17, languageCode: 'en', title: 'A draft', slug: 'draft-17-en',
  subtitle: null, description: '', contentHtml: '', contentJson: '{}', status: 'DRAFT',
  updatedAt: '2026-12-12T12:00:00Z', publishedAt: null, scheduledAt: null,
}

describe('New Post publication recovery', () => {
  const originalWidth = window.innerWidth

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    mocks.tagCatalog = []
    mocks.create.mockResolvedValue({ id: 17, updatedAt: 'base', variants: [initialVariant], tags: [] })
  })

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth })
  })

  it.each([
    ['Publish story', 'PUBLISHED', null],
    ['Schedule story', 'SCHEDULED', '2099-06-15T14:30'],
  ] as const)('preserves edits newer than the acknowledged %s snapshot', async (action, status, time) => {
    let acknowledge!: (result: PostVariant) => void
    let reject!: (reason: Error) => void
    mocks.updateVariant.mockImplementationOnce(() => new Promise<PostVariant>((_, fail) => { reject = fail }))
      .mockImplementation(() => new Promise<PostVariant>(resolve => { acknowledge = resolve }))
    render(<NewPostPage />)
    fireEvent.change(await screen.findByLabelText('Story title'), { target: { value: 'A draft' } })
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    if (time) fireEvent.change(screen.getByLabelText('Date and time'), { target: { value: time } })
    fireEvent.click(screen.getByRole('button', { name: action }))
    await waitFor(() => expect(mocks.updateVariant).toHaveBeenCalledOnce())
    await act(async () => reject(new Error('Fixture connection dropped')))
    expect(await screen.findByText('Fixture connection dropped')).toBeInTheDocument()
    expect(readLocalDraft(newPostDraftStorageKey(1, 5))).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: action }))
    await waitFor(() => expect(mocks.updateVariant).toHaveBeenCalledTimes(2))
    expect(screen.getByLabelText('SEO description and excerpt')).toHaveAttribute('aria-disabled', 'true')

    // An asynchronous editor update can arrive from work started before review locked the inputs.
    act(() => mocks.editorChange?.('<p>Newer local content</p>', '{"newer":true}'))
    expect(mocks.push).not.toHaveBeenCalled()
    const version = '2026-12-12T12:01:00Z'
    await act(async () => acknowledge({
      ...initialVariant, status, updatedAt: version, slug: 'a-draft-17-en', postSettingsVersion: 'confirmed',
      scheduledAt: time ? new Date(time).toISOString() : null,
    }))

    const recovery = readLocalDraft<RecoveryDraft>(postStudioDraftStorageKey(1, 17, 'en', 5))
    expect(recovery?.content).toMatchObject({
      slug: 'a-draft-17-en', contentHtml: '<p>Newer local content</p>', contentJson: '{"newer":true}',
      scheduledAt: time ? new Date(time).toISOString() : null,
    })
    expect(recovery?.version.updatedAt).toBe(version)
    expect(readLocalDraft(newPostDraftStorageKey(1, 5))).toBeNull()
    expect(mocks.push).toHaveBeenCalledWith('/blogs/1/posts/17?lang=en')
    expect(mocks.updateVariant).toHaveBeenCalledTimes(2)
  })

  it('saves the optional display subtitle as story content, separate from the SEO description', async () => {
    mocks.create.mockImplementationOnce(async (_blogId, draft) => ({
      id: 17,
      updatedAt: 'base',
      variants: [{
        ...initialVariant,
        title: draft.title,
        subtitle: draft.subtitle ?? null,
        description: draft.description ?? null,
        contentHtml: draft.contentHtml,
        contentJson: draft.contentJson,
      }],
      tags: [],
    }))
    render(<NewPostPage />)

    fireEvent.change(await screen.findByLabelText('Story title'), { target: { value: 'A story' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Display subtitle' }), {
      target: { value: 'A distinct display subtitle' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save Draft' }))

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/blogs/1/posts/17?lang=en'))
    expect(mocks.create).toHaveBeenCalledWith(1, expect.objectContaining({
      title: 'A story',
      subtitle: 'A distinct display subtitle',
      description: '',
    }))
    expect(mocks.updateVariant).not.toHaveBeenCalled()
  })

  it.each([
    ['  Padded display subtitle  ', 'Padded display subtitle'],
    [' \n\t ', null],
  ] as const)('accepts a server-normalized subtitle on first create (%j)', async (subtitle, savedSubtitle) => {
    mocks.create.mockResolvedValueOnce({
      id: 17,
      updatedAt: 'base',
      variants: [{
        ...initialVariant,
        title: 'A story',
        subtitle: savedSubtitle,
      }],
      tags: [],
    })
    render(<NewPostPage />)

    fireEvent.change(await screen.findByLabelText('Story title'), { target: { value: 'A story' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Display subtitle' }), { target: { value: subtitle } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Draft' }))

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/blogs/1/posts/17?lang=en'))
    expect(mocks.create).toHaveBeenCalledWith(1, expect.objectContaining({ subtitle }))
    expect(screen.queryByText('The account draft differs from this browser’s copy. Compare versions before saving.'))
      .not.toBeInTheDocument()
  })

  it.each([
    ['  Padded display subtitle  ', 'Padded display subtitle'],
    [' \n\t ', null],
  ] as const)('accepts a server-normalized subtitle when retrying an ambiguous create (%j)', async (subtitle, savedSubtitle) => {
    mocks.create.mockRejectedValueOnce(new Error('Connection dropped after creating the draft'))
      .mockResolvedValueOnce({
        id: 17,
        updatedAt: 'base',
        variants: [{
          ...initialVariant,
          title: 'A story',
          subtitle: savedSubtitle,
        }],
        tags: [],
      })
    render(<NewPostPage />)

    fireEvent.change(await screen.findByLabelText('Story title'), { target: { value: 'A story' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Display subtitle' }), { target: { value: subtitle } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Draft' }))
    expect(await screen.findByText('Connection dropped after creating the draft')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Save Draft' }))

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/blogs/1/posts/17?lang=en'))
    expect(mocks.create).toHaveBeenCalledTimes(2)
    expect(mocks.create).toHaveBeenNthCalledWith(2, 1, expect.objectContaining({ subtitle }))
    expect(screen.queryByText('The account draft differs from this browser’s copy. Compare versions before saving.'))
      .not.toBeInTheDocument()
  })

  it('blocks replay when the remote private draft intentionally cleared its subtitle', async () => {
    mocks.create.mockRejectedValueOnce(new Error('Connection dropped after creating the draft'))
      .mockImplementationOnce(async (_blogId, original) => ({
        id: 17,
        updatedAt: 'base',
        variants: [{
          ...initialVariant,
          title: original.title,
          slug: original.slug,
          subtitle: original.subtitle,
          description: original.description,
          contentHtml: original.contentHtml,
          contentJson: original.contentJson,
          studioDraft: {
            revision: 'remote-revision',
            savedAt: '2026-12-12T12:01:00Z',
            content: { ...original, subtitle: null },
          },
        }],
        tags: [],
      }))
    render(<NewPostPage />)

    fireEvent.change(await screen.findByLabelText('Story title'), { target: { value: 'A story' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Display subtitle' }), {
      target: { value: 'Published subtitle' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save Draft' }))
    expect(await screen.findByText('Connection dropped after creating the draft')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Save Draft' }))

    expect(await screen.findByText('The account draft differs from this browser’s copy. Compare versions before saving.'))
      .toBeInTheDocument()
    expect(mocks.create).toHaveBeenCalledTimes(2)
    expect(mocks.updateVariant).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('keeps the keyboard shortcuts reference visible and opens it from New Post', async () => {
    render(<NewPostPage />)

    fireEvent.click(await screen.findByRole('button', { name: 'Keyboard shortcuts' }))

    expect(await screen.findByRole('heading', { name: 'Keyboard Shortcuts' })).toBeInTheDocument()
  })

  it.each([320, 375, 768, 1024])('keeps the New Post editor and actions usable at %i px', async width => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
    const { container } = render(<NewPostPage />)

    const title = await screen.findByLabelText('Story title')
    const saveDraft = await screen.findByRole('button', { name: 'Save Draft' })
    const publish = screen.getByRole('button', { name: 'Publish' })
    const actions = publish.parentElement

    expect(title).toBeVisible()
    expect(title).toHaveClass('w-full', 'break-words')
    expect(saveDraft).toBeVisible()
    expect(publish).toBeVisible()
    expect(actions).toHaveClass('flex-wrap')
    expect(container.querySelector('.max-w-5xl')).toHaveClass('w-full', 'px-4', 'sm:px-8')
  })

  it.each([320, 375])('wraps a long selected tag throughout New Post review at %i px', async width => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
    const longTag = 'longtag'.repeat(16)
    mocks.tagCatalog = [{ id: 9, blogId: 1, name: longTag, slug: 'long-tag', color: null }]
    render(<NewPostPage />)

    fireEvent.change(await screen.findByLabelText('Story title'), { target: { value: 'A long-tag story' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Publish' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: longTag }))

    const summary = await screen.findByText(`EN · ${longTag}`)
    expect(summary).toHaveClass('min-w-0', '[overflow-wrap:anywhere]')
    expect(screen.getByText(longTag, { exact: true })).toHaveClass('min-w-0', '[overflow-wrap:anywhere]')
  })
})
