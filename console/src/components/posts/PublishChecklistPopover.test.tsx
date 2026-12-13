import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import PublishChecklistPopover from './PublishChecklistPopover'

/**
 * Matches the shallowest element whose full textContent equals `text`.
 * Astryx components may split a label across nested spans, so plain
 * getByText (which only reads direct text nodes) can miss them.
 */
function getByShallowText(text: string) {
  return screen.getByText((content, element) => {
    if (!element || element.textContent !== text) return false
    return !Array.from(element.children).some((child) => child.textContent === text)
  })
}

describe('PublishChecklistPopover', () => {
  const defaultProps = {
    title: 'My Complete Article Title',
    slug: 'my-complete-article',
    wordCount: 120,
    description: 'This is a long enough meta description for search snippets.',
    preview: { status: 'ready' as const, data: { excerpt: 'A preview', hasTitleHeading: false } },
    featuredImageUrl: 'https://cdn.example.com/cover.png',
    onOpenSettings: vi.fn(),
  }

  it('renders all checks passed when all criteria are met', () => {
    render(<PublishChecklistPopover {...defaultProps} />)

    expect(screen.getByRole('heading', { name: 'Publish checklist' })).toBeInTheDocument()
    expect(getByShallowText('6/6 passed')).toBeInTheDocument()
    expect(screen.getByText('Ready to publish')).toBeInTheDocument()
  })

  it('warns about empty excerpts and duplicate headings without blocking publishing', () => {
    const onOpenSettings = vi.fn()

    render(
      <PublishChecklistPopover
        {...defaultProps}
        description=""
        featuredImageUrl=""
        preview={{ status: 'ready', data: { excerpt: null, hasTitleHeading: true } }}
        onOpenSettings={onOpenSettings}
      />
    )

    expect(getByShallowText('3/6 passed')).toBeInTheDocument()
    expect(screen.getByText('Add an opening paragraph or a manual excerpt')).toBeInTheDocument()
    expect(screen.getByText(/opening heading that repeats the title/)).toBeInTheDocument()
    expect(screen.getByText('Ready to publish')).toBeInTheDocument()

    const addExcerptBtn = screen.getByRole('button', { name: 'Add excerpt' })
    expect(addExcerptBtn).toBeInTheDocument()
    fireEvent.click(addExcerptBtn)
    expect(onOpenSettings).toHaveBeenCalledTimes(1)

    const uploadCoverBtn = screen.getByRole('button', { name: 'Upload cover' })
    expect(uploadCoverBtn).toBeInTheDocument()
    fireEvent.click(uploadCoverBtn)
    expect(onOpenSettings).toHaveBeenCalledTimes(2)
  })

  it('accepts the automatic excerpt and distinguishes a preview error from missing content', () => {
    const { rerender } = render(<PublishChecklistPopover {...defaultProps} description=" " />)
    expect(screen.getByText('Using an excerpt from the article')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add excerpt' })).not.toBeInTheDocument()

    rerender(<PublishChecklistPopover {...defaultProps} description="" preview={{ status: 'unavailable' }} />)
    expect(screen.getAllByText('Could not check this draft')).toHaveLength(2)
    expect(screen.queryByText('Add an opening paragraph or a manual excerpt')).not.toBeInTheDocument()
  })

  it('marks required fields missing when title or slug is missing', () => {
    render(
      <PublishChecklistPopover
        {...defaultProps}
        title=""
        slug=""
        wordCount={5}
      />
    )

    expect(screen.getByText('Required fields missing')).toBeInTheDocument()
  })

  it('keeps the English body minimum required', () => {
    render(<PublishChecklistPopover {...defaultProps} wordCount={5} />)

    expect(screen.getByText('Required fields missing')).toBeInTheDocument()
    expect(screen.getByText('Write at least 30 words')).toBeInTheDocument()
  })

  it('uses Thai character counts and keeps the translation review advisory', () => {
    render(
      <PublishChecklistPopover
        {...defaultProps}
        languageCode="th"
        counterpartLanguageCode="en"
        counterpartTitle={defaultProps.title}
        title={defaultProps.title}
        description=""
        bodyHtml="<p>สวัสดีชาวโลก</p>"
        wordCount={1}
        seriesOrder={4}
        preview={{ status: 'ready', data: { excerpt: null, hasTitleHeading: false } }}
      />
    )

    expect(screen.getByText('Thai translation review')).toBeInTheDocument()
    expect(screen.getByText('Thai translation review')).toHaveClass('text-sm')
    expect(screen.getByText('Advisory only; publishing is not blocked.')).toHaveClass('text-sm')
    expect(getByShallowText('3 advisory')).toBeInTheDocument()
    expect(screen.getByText(/characters written \(Thai; word count is not estimated\)/)).toBeInTheDocument()
    expect(screen.getByText('Series order 4 is shared by every language variant.')).toBeInTheDocument()
    // The content row is advisory for Thai, so required fields still pass.
    expect(screen.getByText('Ready to publish')).toBeInTheDocument()
    expect(screen.getByText('Ready to publish').parentElement).toHaveClass('text-sm')
  })

  it('reports a clear Thai review when the translation is complete', () => {
    render(
      <PublishChecklistPopover
        {...defaultProps}
        languageCode="th-TH"
        counterpartLanguageCode="en"
        counterpartTitle="Hello world"
        title="สวัสดีชาวโลก"
        description="คำอธิบายภาษาไทย"
        bodyHtml={`<p>${'ภาษาไทย'.repeat(100)}</p>`}
        wordCount={1}
        preview={{ status: 'ready', data: { excerpt: 'ข้อความเปิดบทความ', hasTitleHeading: false } }}
      />
    )

    expect(getByShallowText('Clear')).toBeInTheDocument()
    expect(getByShallowText('6/6 passed')).toBeInTheDocument()
    expect(screen.queryByText('Thai title differs from English')).not.toBeInTheDocument()
  })
})
