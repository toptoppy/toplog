import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import PostSettingsDrawer from './PostSettingsDrawer'

describe('PostSettingsDrawer', () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    activeLang: 'en',
    featuredImageUrl: 'https://example.com/cover.png',
    setFeaturedImageUrl: vi.fn(),
    fileInputRef: React.createRef<HTMLInputElement>(),
    handleImageUpload: vi.fn(),
    description: 'This is a sample post description for testing',
    excerptPreview: { status: 'ready' as const, data: { excerpt: 'Auto copy from the draft.', hasTitleHeading: false } },
    setDescription: vi.fn(),
    handleGenerateSeo: vi.fn(),
    generatingSeo: false,
    seoSuggestions: null,
    onDismissSeoSuggestions: vi.fn(),
    setTitle: vi.fn(),
    isFeatured: false,
    setIsFeatured: vi.fn(),
    isPage: false,
    setIsPage: vi.fn(),
    handleDeletePost: vi.fn(),
    onOpenSeoPreview: vi.fn(),
    canonicalUrl: 'https://original.dev/post',
    setCanonicalUrl: vi.fn(),
  }

  it('does not render anything when isOpen is false', () => {
    const { container } = render(<PostSettingsDrawer {...defaultProps} isOpen={false} />)
    expect(container.firstChild).toBeNull()
  })

  it('previews manual or automatic excerpts without changing the stored description', () => {
    const setDescription = vi.fn()
    const { rerender } = render(<PostSettingsDrawer {...defaultProps} setDescription={setDescription} />)
    expect(screen.getByText('Manual')).toBeInTheDocument()
    expect(screen.getByText(defaultProps.description, { selector: 'p' })).toBeInTheDocument()

    rerender(<PostSettingsDrawer {...defaultProps} description="  " setDescription={setDescription}
      seoSuggestions={{ metaDescription: 'A suggested description.' }} />)
    expect(screen.getByText('Auto')).toBeInTheDocument()
    expect(screen.getByText('Auto copy from the draft.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Meta Description (EN)' })).toHaveValue('  ')
    expect(setDescription).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Use suggested excerpt' }))
    expect(setDescription).toHaveBeenCalledExactlyOnceWith('A suggested description.')
  })

  it('renders correctly when open with SEO button, character counter, and canonical input', () => {
    render(<PostSettingsDrawer {...defaultProps} />)

    // Heading
    expect(screen.getByRole('heading', { name: 'Post settings' })).toBeInTheDocument()
    expect(screen.getByText('Featured cover image', { exact: true })).toBeInTheDocument()

    // SEO Preview Button Trigger
    expect(screen.getByText('SEO & Social Preview')).toBeInTheDocument()
    const previewBtn = screen.getByText('SEO & Social Preview').closest('button')
    expect(previewBtn).toBeInTheDocument()
    if (previewBtn) fireEvent.click(previewBtn)
    expect(defaultProps.onOpenSeoPreview).toHaveBeenCalledTimes(1)

    // Character counter for Meta Description
    expect(screen.getByText(`${defaultProps.description.length} / 160`)).toBeInTheDocument()

    // Canonical URL field
    const canonicalInput = screen.getByPlaceholderText('https://original-source.com/post')
    expect(canonicalInput).toBeInTheDocument()
    expect(canonicalInput).toHaveValue('https://original.dev/post')

    fireEvent.change(canonicalInput, { target: { value: 'https://new-canonical.dev' } })
    // Astryx TextInput calls onChange(value, event) — assert the value arg.
    expect(defaultProps.setCanonicalUrl.mock.calls[0][0]).toBe('https://new-canonical.dev')
  })

  it('renders publish date input and allows backdating', () => {
    const setPublishedAt = vi.fn()
    render(
      <PostSettingsDrawer
        {...defaultProps}
        publishedAt="2024-05-10T12:00:00.000Z"
        setPublishedAt={setPublishedAt}
        postStatus="PUBLISHED"
      />
    )

    expect(screen.getByText('Publish Date')).toBeInTheDocument()
    expect(screen.getByText('Backdating')).toBeInTheDocument()

    const dateInput = screen.getByDisplayValue('2024-05-10T12:00')
    expect(dateInput).toBeInTheDocument()

    fireEvent.change(dateInput, { target: { value: '2023-01-01T09:00' } })
    // Astryx TextInput calls onChange(value, event) — assert the value arg.
    expect(setPublishedAt.mock.calls[0][0]).toBe(new Date('2023-01-01T09:00').toISOString())
  })

  it('shows the Thai translation checklist only for Thai variants', () => {
    const { rerender } = render(
      <PostSettingsDrawer
        {...defaultProps}
        activeLang="en"
        title="Hello world"
        slug="hello-world"
        bodyHtml="<p>Hello world</p>"
        tagCount={2}
        seriesOrder={4}
      />
    )

    expect(screen.queryByText('Thai translation checklist')).not.toBeInTheDocument()

    rerender(
      <PostSettingsDrawer
        {...defaultProps}
        activeLang="th"
        title="สวัสดีชาวโลก"
        slug="sawasdee"
        bodyHtml="<p>สั้น</p>"
        tagCount={2}
        seriesOrder={4}
        counterpartTitle="Hello world"
      />
    )

    expect(screen.getByText('Thai translation checklist')).toBeInTheDocument()
    expect(screen.getByText('Series order 4 is shared by every language variant.')).toBeInTheDocument()
    expect(screen.getByText(/2 shared tags/)).toBeInTheDocument()
  })
})
