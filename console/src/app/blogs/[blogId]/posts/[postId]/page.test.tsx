import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import PostStudioPage from './page'

const mocks = vi.hoisted(() => ({
  api: {
    blogs: { get: vi.fn() },
    posts: {
      get: vi.fn(),
      saveStudioDraft: vi.fn(),
      updateVariant: vi.fn(),
      delete: vi.fn(),
      createVariant: vi.fn(),
    },
    ai: { status: vi.fn(), generateSeo: vi.fn() },
    tags: { list: vi.fn() },
    revisions: { list: vi.fn(), restore: vi.fn() },
    newsletters: { sendForPost: vi.fn() },
    media: { upload: vi.fn() },
  },
}))

vi.mock('next/navigation', () => ({
  useParams: () => ({ blogId: '1', postId: '10' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => ({ get: () => null }),
}))

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}))

vi.mock('@/lib/api', () => ({
  api: mocks.api,
  ApiError: class ApiError extends Error {},
}))

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ user: { id: 1, name: 'Editor', email: 'editor@example.com', role: 'ADMIN' }, loading: false }),
}))

vi.mock('@/lib/usePostContentPreview', () => ({
  usePostContentPreview: () => ({
    status: 'ready',
    data: { excerpt: 'A short preview.', hasTitleHeading: false },
  }),
}))

vi.mock('@/lib/use-focus-return', () => ({ useFocusReturn: () => undefined }))

vi.mock('@/components/editor/TipTapEditor', () => ({ default: () => null }))
vi.mock('@/components/posts/AddLanguageModal', () => ({ default: () => null }))
vi.mock('@/components/posts/AiTranslateModal', () => ({ default: () => null }))
vi.mock('@/components/posts/AiTagPicker', () => ({ default: () => null }))
vi.mock('@/components/posts/WritingStylePanel', () => ({ default: () => null }))
vi.mock('@/components/posts/SendNewsletterModal', () => ({ default: () => null }))
vi.mock('@/components/posts/PostRevisionsModal', () => ({ default: () => null }))
vi.mock('@/components/posts/SeoPreviewModal', () => ({ default: () => null }))
vi.mock('@/components/posts/KeyboardShortcutsModal', () => ({ default: () => null }))
vi.mock('@/components/posts/PublishChecklistPopover', () => ({ default: () => null }))
vi.mock('@/components/posts/PublishStoryDialog', () => ({ default: () => null }))
vi.mock('@/components/posts/StudioRecoveryDialog', () => ({ default: () => null }))
vi.mock('@/components/posts/StoryTitle', () => ({
  default: ({
    title, onChange, subtitle, onSubtitleChange,
  }: {
    title: string
    onChange: (value: string) => void
    subtitle: string
    onSubtitleChange: (value: string) => void
  }) => (
    <>
      <input aria-label="Story title" value={title} onChange={event => onChange(event.target.value)} />
      <input aria-label="Display subtitle" value={subtitle} onChange={event => onSubtitleChange(event.target.value)} />
    </>
  ),
}))
vi.mock('@/components/posts/PostSettingsDrawer', () => ({
  default: ({
    isOpen,
    handleGenerateSeo,
    seoSuggestions,
    setTitle,
  }: {
    isOpen: boolean
    handleGenerateSeo: () => void
    seoSuggestions: { titles: string[] } | null
    setTitle: (value: string) => void
  }) => isOpen ? (
    <section aria-label="Post settings test surface">
      <button type="button" onClick={() => void handleGenerateSeo()}>Generate SEO</button>
      <output data-testid="seo-suggestions">{seoSuggestions?.titles.join(', ') || 'No suggestions'}</output>
      {seoSuggestions?.titles.map(title => (
        <button key={title} type="button" onClick={() => setTitle(title)}>Apply {title}</button>
      ))}
    </section>
  ) : null,
}))

vi.mock('@astryxdesign/core/Badge', () => ({
  Badge: ({ label }: { label: string }) => <span>{label}</span>,
}))
vi.mock('@astryxdesign/core/Banner', () => ({
  Banner: ({ title }: { title: string }) => <div>{title}</div>,
}))
vi.mock('@astryxdesign/core/Button', () => ({
  Button: ({ label, onClick, isDisabled }: { label: string; onClick?: () => void; isDisabled?: boolean }) => (
    <button type="button" onClick={onClick} disabled={isDisabled}>{label}</button>
  ),
}))
vi.mock('@astryxdesign/core/Card', () => ({
  Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock('@astryxdesign/core/IconButton', () => ({
  IconButton: ({ label, onClick, isDisabled }: { label: string; onClick?: () => void; isDisabled?: boolean }) => (
    <button type="button" onClick={onClick} disabled={isDisabled}>{label}</button>
  ),
}))
vi.mock('@astryxdesign/core/SegmentedControl', () => ({
  SegmentedControl: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SegmentedControlItem: ({ children }: { children: React.ReactNode }) => <button type="button">{children}</button>,
}))
vi.mock('@astryxdesign/core/Spinner', () => ({
  Spinner: ({ 'aria-label': label }: { 'aria-label': string }) => <span role="status">{label}</span>,
}))

const blog = {
  id: 1,
  ownerId: 1,
  subdomain: 'engineering',
  customDomain: null,
  title: 'Engineering Journal',
  description: '',
  defaultLanguage: 'en',
  themeName: 'default',
  accentColor: '#000000',
  fontFamily: 'Inter',
  createdAt: '2026-01-01T00:00:00Z',
}

const variant = {
  id: 10,
  postId: 10,
  languageCode: 'en',
  slug: 'original-title',
  title: 'Original title',
  description: 'Original description',
  contentHtml: '<p>Original body copy.</p>',
  contentJson: '{}',
  status: 'DRAFT' as const,
  publishedAt: null,
  scheduledAt: null,
  updatedAt: '2026-12-01T00:00:00Z',
}

const post = {
  id: 10,
  blogId: 1,
  ownerId: 1,
  isFeatured: false,
  isPage: false,
  featuredImageUrl: null,
  canonicalUrl: null,
  updatedAt: '2026-12-01T00:00:00Z',
  createdAt: '2026-12-01T00:00:00Z',
  tags: [],
  variants: [variant],
}

describe('PostStudioPage SEO suggestion freshness', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    mocks.api.blogs.get.mockResolvedValue(blog)
    mocks.api.posts.get.mockResolvedValue(post)
    mocks.api.ai.status.mockResolvedValue({
      configured: true,
      provider: 'Test provider',
      model: 'test-model',
      editorialEnabled: true,
    })
    mocks.api.ai.generateSeo.mockResolvedValue({
      titles: ['Suggested title'],
      metaDescription: 'Suggested description',
      tags: [],
    })
    mocks.api.tags.list.mockResolvedValue([])
    mocks.api.revisions.list.mockResolvedValue([])
  })

  it('discards SEO suggestions after applying a suggested title', async () => {
    render(<PostStudioPage />)

    fireEvent.click(await screen.findByRole('button', { name: 'Toggle Post Settings' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Generate SEO' }))

    await waitFor(() => {
      expect(screen.getByTestId('seo-suggestions')).toHaveTextContent('Suggested title')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Apply Suggested title' }))

    await waitFor(() => {
      expect(screen.getByTestId('seo-suggestions')).toHaveTextContent('No suggestions')
    })
  })

  it('discards SEO suggestions after manually changing the title', async () => {
    render(<PostStudioPage />)

    fireEvent.click(await screen.findByRole('button', { name: 'Toggle Post Settings' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Generate SEO' }))

    await waitFor(() => {
      expect(screen.getByTestId('seo-suggestions')).toHaveTextContent('Suggested title')
    })

    fireEvent.change(screen.getByRole('textbox', { name: 'Story title' }), {
      target: { value: 'A different title' },
    })

    await waitFor(() => {
      expect(screen.getByTestId('seo-suggestions')).toHaveTextContent('No suggestions')
    })
  })

  it('keeps an intentionally empty restored subtitle instead of falling back to the live variant', async () => {
    mocks.api.posts.get.mockResolvedValue({
      ...post,
      variants: [{
        ...variant,
        status: 'PUBLISHED',
        subtitle: 'Current published subtitle',
        studioDraft: {
          revision: 'draft-2',
          savedAt: '2026-12-02T00:00:00Z',
          content: {
            title: 'Restored snapshot',
            slug: 'original-title',
            subtitle: null,
            description: 'Restored description',
            contentHtml: '<p>Restored copy.</p>',
            contentJson: '{}',
          },
        },
      }],
    })

    render(<PostStudioPage />)

    expect(await screen.findByRole('textbox', { name: 'Story title' })).toHaveValue('Restored snapshot')
    expect(screen.getByRole('textbox', { name: 'Display subtitle' })).toHaveValue('')
    expect(mocks.api.posts.updateVariant).not.toHaveBeenCalled()
  })

  it('warns when an older scheduled story needs settings review', async () => {
    mocks.api.posts.get.mockResolvedValue({
      ...post,
      variants: [{
        ...variant,
        status: 'SCHEDULED',
        scheduledAt: '2026-12-12T00:00:00Z',
        requiresScheduleReview: true,
      }],
    })

    render(<PostStudioPage />)

    expect(await screen.findByText(
      'This schedule needs review before it can publish. Review its settings and reschedule it to continue.',
    )).toBeInTheDocument()
  })
})
