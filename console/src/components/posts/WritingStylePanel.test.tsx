import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type WritingProfile, type WritingSource } from '@/lib/api'
import WritingStylePanel from './WritingStylePanel'

vi.mock('@/lib/api', () => ({
  api: {
    ai: {
      writingStyle: vi.fn(),
      reviewWriting: vi.fn(),
      proposeWritingProfile: vi.fn(),
      saveWritingProfile: vi.fn(),
      clearWritingProfile: vi.fn(),
    },
  },
}))

const provider = {
  configured: true,
  editorialEnabled: true,
  writingStyleEnabled: true,
  provider: 'Fixture provider',
  baseUrl: 'https://ai.example',
  model: 'fixture',
}
const draft = { title: 'A draft', description: '', contentHtml: '<p>A grounded sentence.</p>', languageCode: 'en' }
const generalFeedback = { strengths: ['A clear opening.'], suggestions: [], usedStyleExamples: false }

describe('WritingStylePanel feedback basis', () => {
  afterEach(() => vi.clearAllMocks())

  it('discloses general feedback when fewer than two language samples are available', async () => {
    vi.mocked(api.ai.writingStyle).mockResolvedValue({
      profile: null,
      articles: [{ postId: 1, title: 'One published sample' }],
    })
    vi.mocked(api.ai.reviewWriting).mockResolvedValue(generalFeedback)

    render(<WritingStylePanel blogId={1} draft={draft} provider={provider} />)

    expect(await screen.findByText(
      'Fewer than two published English samples are available. Draft reviews will use general editorial feedback.',
    )).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Review this draft' }))

    expect(await screen.findByText(
      'There were not enough usable English style examples, so this review used general editorial feedback.',
    )).toBeInTheDocument()
  })

  it('identifies when draft feedback used saved style examples', async () => {
    vi.mocked(api.ai.writingStyle).mockResolvedValue({
      profile: {
        sourceIds: [1, 2],
        observations: [{ text: 'Uses practical openings', postId: 1, quote: 'A practical example.' }],
        preferences: '',
      },
      articles: [
        { postId: 1, title: 'Sample one' },
        { postId: 2, title: 'Sample two' },
      ],
    })
    vi.mocked(api.ai.reviewWriting).mockResolvedValue({
      strengths: ['A clear opening.'],
      suggestions: [],
      usedStyleExamples: true,
    })

    render(<WritingStylePanel blogId={1} draft={draft} provider={provider} />)

    expect(await screen.findByText('Published samples (select 2–5)')).toBeInTheDocument()
    expect(screen.queryByText(/Draft reviews will use general editorial feedback/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Review this draft' }))

    expect(await screen.findByText('This review used your English style examples.')).toBeInTheDocument()
  })

  it('keeps manual profile management available while writing-style AI is disabled', async () => {
    vi.mocked(api.ai.writingStyle).mockResolvedValue({
      profile: null,
      articles: [
        { postId: 1, title: 'Sample one' },
        { postId: 2, title: 'Sample two' },
      ],
    })
    vi.mocked(api.ai.saveWritingProfile).mockResolvedValue(undefined)

    render(
      <WritingStylePanel
        blogId={1}
        draft={draft}
        provider={{ ...provider, writingStyleEnabled: false }}
      />,
    )

    expect(await screen.findByText('AI writing-style tools are disabled for this blog.')).toBeInTheDocument()
    const generate = screen.getByRole('button', { name: 'Generate profile for review' })
    const review = screen.getByRole('button', { name: 'Review this draft' })
    expect(generate).toHaveAttribute('aria-disabled', 'true')
    expect(review).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('button', { name: 'Save profile' })).not.toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(generate)
    fireEvent.click(review)
    expect(api.ai.proposeWritingProfile).not.toHaveBeenCalled()
    expect(api.ai.reviewWriting).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }))

    expect(await screen.findByText('Writing profile saved.')).toBeInTheDocument()
    expect(api.ai.saveWritingProfile).toHaveBeenCalledWith(1, 'en', {
      sourceIds: [],
      observations: [],
      preferences: '',
    })
  })

  it('clears one language’s feedback basis while loading another language', async () => {
    vi.mocked(api.ai.writingStyle)
      .mockResolvedValueOnce({
        profile: {
          sourceIds: [1, 2],
          observations: [{ text: 'Uses practical openings', postId: 1, quote: 'A practical example.' }],
          preferences: '',
        },
        articles: [
          { postId: 1, title: 'Sample one' },
          { postId: 2, title: 'Sample two' },
        ],
      })
      .mockResolvedValueOnce({
        profile: null,
        articles: [{ postId: 3, title: 'ตัวอย่างภาษาไทย' }],
      })
    vi.mocked(api.ai.reviewWriting).mockResolvedValue({
      strengths: ['A clear opening.'],
      suggestions: [],
      usedStyleExamples: true,
    })

    const { rerender } = render(<WritingStylePanel blogId={1} draft={draft} provider={provider} />)
    expect(await screen.findByText('Published samples (select 2–5)')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Review this draft' }))
    expect(await screen.findByText('This review used your English style examples.')).toBeInTheDocument()

    rerender(<WritingStylePanel blogId={1} draft={{ ...draft, languageCode: 'th' }} provider={provider} />)

    expect(screen.queryByText('This review used your English style examples.')).not.toBeInTheDocument()
    expect(screen.queryByText('This review used your Thai style examples.')).not.toBeInTheDocument()
    expect(await screen.findByText(/Fewer than two published .* samples are available/)).toBeInTheDocument()
    expect(screen.queryByText('This review used your English style examples.')).not.toBeInTheDocument()
  })

  it('does not apply an in-flight review after switching languages', async () => {
    const englishFeedback = {
      strengths: ['A clear opening.'],
      suggestions: [],
      usedStyleExamples: true,
    }
    let resolveReview: (result: typeof englishFeedback) => void = () => {}
    vi.mocked(api.ai.writingStyle)
      .mockResolvedValueOnce({
        profile: {
          sourceIds: [1, 2],
          observations: [{ text: 'Uses practical openings', postId: 1, quote: 'A practical example.' }],
          preferences: '',
        },
        articles: [
          { postId: 1, title: 'Sample one' },
          { postId: 2, title: 'Sample two' },
        ],
      })
      .mockResolvedValueOnce({
        profile: null,
        articles: [{ postId: 3, title: 'ตัวอย่างภาษาไทย' }],
      })
    vi.mocked(api.ai.reviewWriting).mockImplementation(() => new Promise(resolve => {
      resolveReview = resolve
    }))

    const { rerender } = render(<WritingStylePanel blogId={1} draft={draft} provider={provider} />)
    expect(await screen.findByText('Published samples (select 2–5)')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Review this draft' }))

    rerender(<WritingStylePanel blogId={1} draft={{ ...draft, languageCode: 'th' }} provider={provider} />)
    expect(await screen.findByText(/Fewer than two published .* samples are available/)).toBeInTheDocument()

    await act(async () => resolveReview(englishFeedback))

    expect(screen.queryByText('This review used your Thai style examples.')).not.toBeInTheDocument()
    expect(screen.queryByText('This review used your English style examples.')).not.toBeInTheDocument()
  })

  it('ignores a late profile response for the previous language', async () => {
    type WritingStyleResult = { profile: WritingProfile | null; articles: WritingSource[] }
    let resolveEnglishProfile: (result: WritingStyleResult) => void = () => {}
    const englishProfileRequest = new Promise<WritingStyleResult>(resolve => {
      resolveEnglishProfile = resolve
    })
    vi.mocked(api.ai.writingStyle)
      .mockImplementationOnce(() => englishProfileRequest)
      .mockResolvedValueOnce({
        profile: null,
        articles: [{ postId: 3, title: 'ตัวอย่างภาษาไทย' }],
      })

    const { rerender } = render(<WritingStylePanel blogId={1} draft={draft} provider={provider} />)
    expect(await screen.findByText('Loading the English writing profile…')).toBeInTheDocument()

    rerender(<WritingStylePanel blogId={1} draft={{ ...draft, languageCode: 'th' }} provider={provider} />)
    expect(await screen.findByText(/Fewer than two published .* samples are available/)).toBeInTheDocument()

    await act(async () => resolveEnglishProfile({
      profile: {
        sourceIds: [11, 12],
        observations: [{ text: 'English-only observation', postId: 11, quote: 'An English quote.' }],
        preferences: 'English-only preference',
      },
      articles: [
        { postId: 11, title: 'English-only sample one' },
        { postId: 12, title: 'English-only sample two' },
      ],
    }))

    expect(screen.queryByText('English-only sample one')).not.toBeInTheDocument()
    expect(screen.queryByText('English-only observation')).not.toBeInTheDocument()
    expect(screen.queryByDisplayValue('English-only preference')).not.toBeInTheDocument()
  })
})
