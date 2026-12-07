import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import SeoPreviewModal from './SeoPreviewModal'

/**
 * Matches the shallowest element whose full textContent equals `text`
 * (or matches, when `text` is a RegExp). Astryx components (Badge,
 * Button) may split a label across nested spans, so plain getByText
 * (which only reads direct text nodes) can miss them.
 */
function getByShallowText(text: string | RegExp) {
  const matches = (t: string) =>
    typeof text === 'string' ? t === text : text.test(t)
  return screen.getByText((content, element) => {
    if (!element || !matches(element.textContent ?? '')) return false
    return !Array.from(element.children).some((child) => matches(child.textContent ?? ''))
  })
}

describe('SeoPreviewModal', () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    blogId: 1,
    postId: 1,
    blogTitle: 'Tech Insights',
    subdomain: 'tech-insights',
    customDomain: null,
    activeLang: 'en',
    title: 'Getting Started with Kotlin and Ktor',
    setTitle: vi.fn(),
    slug: 'getting-started-kotlin-ktor',
    setSlug: vi.fn(),
    description: 'Learn how to build resilient APIs in Kotlin with Ktor.',
    setDescription: vi.fn(),
    featuredImageUrl: 'https://images.unsplash.com/photo-test.jpg',
    setFeaturedImageUrl: vi.fn(),
    canonicalUrl: 'https://original-publisher.com/kotlin-guide',
    setCanonicalUrl: vi.fn(),
    handleGenerateSeo: vi.fn(),
    generatingSeo: false,
  }

  it('renders nothing when isOpen is false', () => {
    const { container } = render(<SeoPreviewModal {...defaultProps} isOpen={false} />)
    expect(container.firstChild).toBeNull()
  })

  it('renders modal header, health score, and Google SERP preview by default', () => {
    render(<SeoPreviewModal {...defaultProps} />)

    // Modal Header
    expect(screen.getByText('SEO & Social Share Preview')).toBeInTheDocument()

    // Title in SERP preview (rendered as "<title> - <blogTitle>")
    expect(screen.getByText(/Getting Started with Kotlin and Ktor - Tech Insights/i)).toBeInTheDocument()

    // Breadcrumb slug in SERP preview
    expect(screen.getByText(/getting-started-kotlin-ktor/i)).toBeInTheDocument()

    // SERP Snippet description
    expect(screen.getByText(defaultProps.description)).toBeInTheDocument()

    // Health score (Badge label may be split across nested spans)
    expect(getByShallowText(/SEO Score: \d+\/100/)).toBeInTheDocument()
  })

  it('switches preview between Twitter/X, Facebook, and LinkedIn platforms in Social Cards tab', () => {
    render(<SeoPreviewModal {...defaultProps} />)

    // Switch to Social Cards tab (TabList renders role="tab")
    const socialCardsTab = screen.getByRole('tab', { name: /Social Cards/i })
    fireEvent.click(socialCardsTab)

    // Switch to Twitter/X platform (SegmentedControl renders role="radio")
    const twitterTab = screen.getByRole('radio', { name: /Twitter \/ X/i })
    fireEvent.click(twitterTab)
    expect(screen.getByText('@tech-insights')).toBeInTheDocument()

    // Switch to Facebook platform
    const fbTab = screen.getByRole('radio', { name: /Facebook/i })
    fireEvent.click(fbTab)
    expect(screen.getByText('Published • Public')).toBeInTheDocument()

    // Switch to LinkedIn platform
    const linkedinTab = screen.getByRole('radio', { name: /LinkedIn/i })
    fireEvent.click(linkedinTab)
    expect(screen.getByText('Engineering & Tech Publication')).toBeInTheDocument()
  })

  it('previews the automatic excerpt and only applies suggestions by request', () => {
    const setDescription = vi.fn()
    render(<SeoPreviewModal {...defaultProps} description="" setDescription={setDescription}
      excerptPreview={{ status: 'ready', data: { excerpt: 'Automatic snippet.', hasTitleHeading: false } }}
      suggestedDescription="Suggested snippet." />)
    expect(screen.getByText('Automatic snippet.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: /Metadata & Canonical/i }))
    expect(screen.getByText('Suggested snippet.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Meta Description (EN)' })).toHaveValue('')
    expect(setDescription).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Use suggested excerpt' }))
    expect(setDescription).toHaveBeenCalledExactlyOnceWith('Suggested snippet.')
  })

  it('handles canonical URL and title input changes in Metadata tab', () => {
    render(<SeoPreviewModal {...defaultProps} />)

    // Switch to Metadata & Canonical tab
    const metaTab = screen.getByRole('tab', { name: /Metadata & Canonical/i })
    fireEvent.click(metaTab)

    const canonicalInput = screen.getByDisplayValue('https://original-publisher.com/kotlin-guide')
    expect(canonicalInput).toBeInTheDocument()

    fireEvent.change(canonicalInput, { target: { value: 'https://syndicated.dev/kotlin' } })
    // Astryx TextInput calls onChange(value, event) — assert the value arg.
    expect(defaultProps.setCanonicalUrl.mock.calls[0][0]).toBe('https://syndicated.dev/kotlin')
  })

  it('invokes onClose when Done button is clicked', () => {
    render(<SeoPreviewModal {...defaultProps} />)

    const doneBtn = screen.getByRole('button', { name: /Done/i })
    fireEvent.click(doneBtn)
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1)
  })
})
