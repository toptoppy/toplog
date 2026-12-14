import { act, renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { api, type PostRenderPreview } from './api'
import { usePostRenderPreview } from './usePostRenderPreview'

vi.mock('./api', () => ({ api: { posts: { renderPreview: vi.fn() } } }))

it('ignores an old response after the active preview draft changes', async () => {
  const request = vi.mocked(api.posts.renderPreview)
  let completeOld: (result: PostRenderPreview) => void = () => { throw new Error('Preview did not start') }
  request.mockImplementationOnce(() => new Promise(resolve => { completeOld = resolve }))
  request.mockResolvedValueOnce({ html: '<article>Updated draft</article>' })
  const { result, rerender } = renderHook(({ contentHtml }) => usePostRenderPreview(1, {
    title: 'Draft',
    slug: 'draft',
    contentHtml,
    languageCode: 'en',
  }), { initialProps: { contentHtml: '<p>Original draft</p>' } })

  await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
  rerender({ contentHtml: '<p>Updated draft</p>' })
  expect(request.mock.calls[0][2].aborted).toBe(true)
  expect(result.current.status).toBe('checking')
  await waitFor(() => expect(result.current).toEqual({
    status: 'ready',
    data: { html: '<article>Updated draft</article>' },
  }))
  await act(async () => completeOld({ html: '<article>Original draft</article>' }))
  expect(result.current).toMatchObject({ data: { html: '<article>Updated draft</article>' } })
})
