import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import ArticlePreview from './ArticlePreview'

const mockPreview = vi.hoisted(() => ({ html: '<article>Draft</article>' }))

vi.mock('@/lib/usePostRenderPreview', () => ({
  usePostRenderPreview: () => ({ status: 'ready', data: { html: mockPreview.html } }),
}))

it('renders the private article preview without enabling scripts', () => {
  mockPreview.html = '<article>Draft</article>'
  render(
    <ArticlePreview
      blogId={1}
      html="<p>Draft</p>"
      languageCode="en"
      thai={false}
      title="Draft"
      slug="draft"
    />,
  )

  const frame = screen.getByTitle('Article preview using the blog theme')
  expect(frame.getAttribute('sandbox')).toBe('')
})

it('resolves theme assets against the public blog origin in a full HTML document', () => {
  mockPreview.html = '<!doctype html><html><head lang="en"><link rel="stylesheet" href="/assets/style.css"></head><body>Draft</body></html>'
  render(
    <ArticlePreview
      blogId={1}
      html="<p>Draft</p>"
      languageCode="en"
      thai={false}
      title="Draft"
      slug="draft"
      publicPostUrl="https://reader.example.test/posts/draft"
    />,
  )

  const source = screen.getByTitle('Article preview using the blog theme').getAttribute('srcdoc') ?? ''
  expect(source).toContain('<head lang="en"><base href="https://reader.example.test/">')
  const document = new DOMParser().parseFromString(source, 'text/html')
  const base = document.querySelector('head > base')
  const stylesheet = document.querySelector('link[rel="stylesheet"]')

  expect(base?.getAttribute('href')).toBe('https://reader.example.test/')
  expect(new URL(stylesheet?.getAttribute('href') ?? '', base?.getAttribute('href')).origin)
    .toBe('https://reader.example.test')
})
