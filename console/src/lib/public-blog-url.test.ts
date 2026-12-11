import { describe, expect, it } from 'vitest'
import { publicBlogUrl } from './public-blog-url'

describe('publicBlogUrl', () => {
  const blog = { subdomain: 'field-notes', customDomain: null }

  it.each([
    'http://127.0.0.1:3000',
    'http://localhost:3000',
    'http://console.localhost:3000',
    'http://[::1]:3000',
  ])('uses the local publishing port when Studio is at %s', (studio) => {
    expect(publicBlogUrl({ ...blog, publicBaseDomain: 'localhost' }, new URL(studio)))
      .toBe('http://field-notes.localhost:8080')
  })

  it.each([
    ['http://console.localhost', 'http://field-notes.localhost'],
    ['https://console.example.com', 'https://field-notes.example.com'],
  ])('preserves host-based routing when Studio is at %s', (studio, expected) => {
    expect(publicBlogUrl(blog, new URL(studio))).toBe(expected)
  })

  it.each([
    'https://console.internal.example.com',
    'http://studio.tailnet.example.com:8443',
  ])('uses the publishing domain when Studio is at %s', (studio) => {
    const publishedBlog = { ...blog, publicBaseDomain: 'blog.example.com' }
    expect(publicBlogUrl(publishedBlog, new URL(studio))).toBe('https://field-notes.blog.example.com')
  })

  it('keeps a configured custom domain', () => {
    expect(publicBlogUrl({ ...blog, customDomain: 'field-notes.example', publicBaseDomain: 'blog.example.com' }, new URL('http://127.0.0.1:3000')))
      .toBe('https://field-notes.example')
  })
})
