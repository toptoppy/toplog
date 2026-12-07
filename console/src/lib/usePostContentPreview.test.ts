import { act, renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { api, type PostContentPreview } from './api'
import { usePostContentPreview } from './usePostContentPreview'

vi.mock('./api', () => ({ api: { posts: { previewContent: vi.fn() } } }))

it('ignores an old response after the active article draft changes', async () => {
  const request = vi.mocked(api.posts.previewContent)
  let completeOld: (result: PostContentPreview) => void = () => { throw new Error('Preview did not start') }
  request.mockImplementationOnce(() => new Promise(resolve => { completeOld = resolve }))
  request.mockResolvedValueOnce({ excerpt: 'Thai draft', hasTitleHeading: false })
  const { result, rerender } = renderHook(({ languageCode }) => usePostContentPreview(1, true, {
    title: 'Draft',
    description: '',
    contentHtml: '<p>Content</p>',
    languageCode,
  }), { initialProps: { languageCode: 'en' } })
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
  rerender({ languageCode: 'th' })
  expect(request.mock.calls[0][2].aborted).toBe(true)
  expect(result.current.status).toBe('checking')
  await waitFor(() => expect(result.current).toEqual({
    status: 'ready', data: { excerpt: 'Thai draft', hasTitleHeading: false },
  }))
  await act(async () => completeOld({ excerpt: 'Old draft', hasTitleHeading: true }))
  expect(result.current).toMatchObject({ data: { excerpt: 'Thai draft' } })
})
