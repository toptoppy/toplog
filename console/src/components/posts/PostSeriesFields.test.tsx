import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import { changedSeriesFields, seriesFormFromPost } from '@/lib/post-series'
import PostSeriesFields from './PostSeriesFields'

vi.mock('@/lib/api', () => ({ api: { posts: { checkSeriesOrder: vi.fn() } } }))

it('loads the saved series and warns about duplicate order without disabling editing', async () => {
  vi.mocked(api.posts.checkSeriesOrder).mockResolvedValueOnce({ duplicate: true })
  const value = seriesFormFromPost({ seriesSlug: 'beyond-the-code', seriesTitle: 'Beyond the Code', seriesOrder: 4 })
  const onChange = vi.fn()
  render(<PostSeriesFields blogId={3} postId={7} value={value} onChange={onChange} />)
  expect(screen.getByRole('textbox', { name: 'Series title' })).toHaveValue('Beyond the Code')
  expect(await screen.findByText(/Another post in this series has this order/)).toBeVisible()
  expect(api.posts.checkSeriesOrder).toHaveBeenCalledWith(3, 7, 'beyond-the-code', 4, expect.any(AbortSignal))
  fireEvent.change(screen.getByRole('textbox', { name: 'Series order' }), { target: { value: '5' } })
  expect(onChange).toHaveBeenCalledWith({ ...value, order: '5' })
  fireEvent.click(screen.getByRole('button', { name: 'Clear series fields' }))
  expect(onChange).toHaveBeenLastCalledWith(seriesFormFromPost())
})

it('keeps series guidance readable and uses the standard spacing step', () => {
  render(<PostSeriesFields blogId={3} postId={7} value={seriesFormFromPost()} onChange={vi.fn()} />)

  expect(screen.getByRole('heading', { name: 'Series' })).toHaveClass('text-sm')
  expect(screen.getByText('Optional. Change these settings for all languages of this post.')).toHaveClass(
    'text-sm',
    'text-console-muted',
  )
  expect(screen.getByRole('heading', { name: 'Series' }).parentElement).toHaveClass('space-y-2')
})

it('leaves ordinary posts alone, sends changes, and supports clearing a number or a series', () => {
  const saved = { seriesSlug: 'beyond', seriesTitle: 'Beyond', seriesOrder: 4 }
  expect(changedSeriesFields(seriesFormFromPost())).toEqual({})
  expect(changedSeriesFields(seriesFormFromPost(saved), saved)).toEqual({})
  expect(changedSeriesFields({ ...seriesFormFromPost(saved), order: '' }, saved)).toEqual({
    seriesSlug: 'beyond', seriesTitle: 'Beyond', seriesOrder: null,
  })
  expect(changedSeriesFields(seriesFormFromPost(), saved)).toEqual({ seriesSlug: '' })
  expect(changedSeriesFields({ slug: ' Beyond ', title: ' Beyond ', order: '4' })).toEqual(saved)
  expect(() => changedSeriesFields({ slug: 'beyond', title: 'Beyond', order: '1.5' })).toThrow('positive whole number')
})
