import React from 'react'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import PublishStoryDialog from './PublishStoryDialog'
import type { Tag } from '@/lib/types'

const tags: Tag[] = [
  { id: 1, blogId: 4, name: 'Writing', slug: 'writing', color: null },
  { id: 2, blogId: 4, name: 'Research', slug: 'research', color: null },
]

const props = () => ({
  title: 'A careful story',
  slug: '',
  suggestedSlug: 'a-careful-story',
  language: 'en',
  busy: false,
  updating: false,
  onSlugChange: vi.fn(),
  onPreview: vi.fn(),
  onConfirm: vi.fn(),
  onClose: vi.fn(),
})

const originalTimezone = process.env.TZ
const originalViewportWidth = window.innerWidth
beforeAll(() => { process.env.TZ = 'America/New_York' })
afterAll(() => {
  if (originalTimezone === undefined) delete process.env.TZ
  else process.env.TZ = originalTimezone
})
afterEach(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalViewportWidth })
})

describe('PublishStoryDialog', () => {
  it('lets a new story review SEO, tags, cover, and a scheduled publication', () => {
    const dialog = props()
    const onDescriptionChange = vi.fn()
    const onTagIdsChange = vi.fn()
    const onFeaturedImageUrlChange = vi.fn()
    const onSchedule = vi.fn()

    render(
      <PublishStoryDialog
        {...dialog}
        description="A factual summary"
        tagOptions={tags}
        selectedTagIds={[1]}
        featuredImageUrl="https://images.example.test/cover.png"
        onDescriptionChange={onDescriptionChange}
        onTagIdsChange={onTagIdsChange}
        onFeaturedImageUrlChange={onFeaturedImageUrlChange}
        onSchedule={onSchedule}
      />,
    )

    fireEvent.change(screen.getByLabelText('SEO description and excerpt'), {
      target: { value: 'Updated description' },
    })
    expect(onDescriptionChange.mock.calls[0]?.[0]).toBe('Updated description')

    fireEvent.click(screen.getByRole('checkbox', { name: 'Research' }))
    expect(onTagIdsChange).toHaveBeenCalledWith([1, 2])

    fireEvent.change(screen.getByLabelText('Featured cover image URL'), {
      target: { value: 'https://images.example.test/new-cover.png' },
    })
    expect(onFeaturedImageUrlChange.mock.calls[0]?.[0]).toBe('https://images.example.test/new-cover.png')

    fireEvent.change(screen.getByLabelText('Date and time'), {
      target: { value: '2030-06-15T14:30' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Schedule story' }))
    expect(onSchedule).toHaveBeenCalledWith('2030-06-15T18:30:00.000Z')
    fireEvent.click(screen.getByRole('button', { name: 'Publish story' }))
    expect(dialog.onConfirm).toHaveBeenCalledOnce()
  })

  it('rejects a schedule time that has already passed', () => {
    const onSchedule = vi.fn()
    render(<PublishStoryDialog {...props()} onSchedule={onSchedule} />)

    fireEvent.change(screen.getByLabelText('Date and time'), {
      target: { value: '2020-01-01T10:00' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Schedule story' }))

    expect(onSchedule).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a future date and time.')
  })

  it('requires a date and time before scheduling', () => {
    const onSchedule = vi.fn()
    render(<PublishStoryDialog {...props()} onSchedule={onSchedule} />)

    fireEvent.click(screen.getByRole('button', { name: 'Schedule story' }))

    expect(onSchedule).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a future date and time.')
  })

  it('only publishes from the explicit action, not form submission from metadata', () => {
    const dialog = props()
    render(<PublishStoryDialog {...dialog} onSchedule={vi.fn()} />)
    const slug = screen.getByLabelText('URL slug')
    const form = slug.closest('form')
    expect(form).not.toBeNull()
    fireEvent.submit(form!)
    expect(dialog.onConfirm).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Publish story' }))
    expect(dialog.onConfirm).toHaveBeenCalledOnce()
  })

  it('validates and focuses the slug for both publication actions', () => {
    const dialog = props()
    const onSchedule = vi.fn()
    render(<PublishStoryDialog {...dialog} slug="bad/slug" onSchedule={onSchedule} />)
    const slug = screen.getByLabelText('URL slug')
    for (const name of ['Publish story', 'Schedule story']) {
      fireEvent.click(screen.getByRole('button', { name }))
      expect(slug).toHaveFocus()
    }
    expect(slug).toHaveAttribute('aria-invalid', 'true')
    expect(dialog.onConfirm).not.toHaveBeenCalled()
    expect(onSchedule).not.toHaveBeenCalled()
  })

  it('accepts uploaded cover paths for both publication actions', () => {
    const dialog = props()
    const onSchedule = vi.fn()
    render(
      <PublishStoryDialog
        {...dialog}
        featuredImageUrl="/uploads/cover.png"
        onFeaturedImageUrlChange={vi.fn()}
        onSchedule={onSchedule}
      />,
    )

    fireEvent.change(screen.getByLabelText('Date and time'), {
      target: { value: '2099-06-15T14:30' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Schedule story' }))
    fireEvent.click(screen.getByRole('button', { name: 'Publish story' }))

    expect(onSchedule).toHaveBeenCalledOnce()
    expect(dialog.onConfirm).toHaveBeenCalledOnce()
  })

  it.each(['javascript:alert(1)', 'https://'])('rejects invalid cover source %s before either publication action', featuredImageUrl => {
    const dialog = props()
    const onSchedule = vi.fn()
    render(
      <PublishStoryDialog
        {...dialog}
        featuredImageUrl={featuredImageUrl}
        onFeaturedImageUrlChange={vi.fn()}
        onSchedule={onSchedule}
      />,
    )

    fireEvent.change(screen.getByLabelText('Date and time'), {
      target: { value: '2099-06-15T14:30' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Schedule story' }))
    fireEvent.click(screen.getByRole('button', { name: 'Publish story' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Use an uploaded image or an HTTP(S) image URL.')
    expect(onSchedule).not.toHaveBeenCalled()
    expect(dialog.onConfirm).not.toHaveBeenCalled()
  })

  it('allows long tag names to wrap in the review summary and tag controls', () => {
    const longTag = 'W'.repeat(100)
    render(
      <PublishStoryDialog
        {...props()}
        tags={[longTag]}
        tagOptions={[{ id: 3, blogId: 4, name: longTag, slug: 'long-tag', color: null }]}
        selectedTagIds={[3]}
        onTagIdsChange={vi.fn()}
      />,
    )

    expect(screen.getByText(`EN · ${longTag}`)).toHaveClass('[overflow-wrap:anywhere]')
    expect(screen.getByText(longTag, { exact: true })).toHaveClass('min-w-0', '[overflow-wrap:anywhere]')
  })

  it('keeps a maximum-length tag wrap-safe in Edit Post review at 320px', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 })
    const maximumLengthTag = 'W'.repeat(100)
    render(
      <PublishStoryDialog
        {...props()}
        updating
        tags={[maximumLengthTag]}
        tagOptions={[{ id: 3, blogId: 4, name: maximumLengthTag, slug: 'long-tag', color: null }]}
        selectedTagIds={[3]}
        onTagIdsChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Review published update' })).toBeInTheDocument()
    expect(window.innerWidth).toBe(320)
    expect(screen.getByText(`EN · ${maximumLengthTag}`)).toHaveClass('min-w-0', '[overflow-wrap:anywhere]')
    expect(screen.getByText(maximumLengthTag, { exact: true })).toHaveClass('min-w-0', '[overflow-wrap:anywhere]')
  })

  it('rejects a nonexistent daylight-saving time and shows the scheduling timezone', () => {
    const onSchedule = vi.fn()
    render(<PublishStoryDialog {...props()} onSchedule={onSchedule} />)

    expect(screen.getByText('Scheduled times use your device’s local time zone (America/New_York).')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Date and time'), {
      target: { value: '2030-03-10T02:30' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Schedule story' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      'That local time does not exist because clocks move forward. Choose another time.',
    )
    expect(onSchedule).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Date and time'), {
      target: { value: '2030-03-10T03:30' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Schedule story' }))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(onSchedule).toHaveBeenCalledExactlyOnceWith('2030-03-10T07:30:00.000Z')
  })

  it('does not offer scheduling on a published story and locks metadata while saving', () => {
    render(<PublishStoryDialog {...props()} updating busy onSchedule={vi.fn()} onDescriptionChange={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Schedule story' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('SEO description and excerpt')).toHaveAttribute('aria-disabled', 'true')
  })
})
