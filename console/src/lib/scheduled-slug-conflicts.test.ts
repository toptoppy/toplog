import { describe, expect, it } from 'vitest'
import type { PostListItem } from './types'
import { findScheduledSlugConflicts } from './scheduled-slug-conflicts'

function post(id: number, variants: NonNullable<PostListItem['variants']>): PostListItem {
  return {
    id,
    blogId: 1,
    isFeatured: false,
    isPage: false,
    featuredImageUrl: null,
    createdAt: '2026-12-12T00:00:00Z',
    variant: variants[0] ? {
      ...variants[0],
      description: null,
      contentJson: '{}',
      contentHtml: '',
      publishedAt: null,
      scheduledAt: variants[0].scheduledAt ?? null,
      updatedAt: '2026-12-12T00:00:00Z',
    } : null,
    variants,
    tags: [],
  }
}

describe('findScheduledSlugConflicts', () => {
  it('reports duplicate public claims when at least one is scheduled', () => {
    const conflicts = findScheduledSlugConflicts([
      post(1, [
        { id: 1, postId: 1, languageCode: 'en', title: 'Live story', slug: 'shared-url', status: 'PUBLISHED' },
        { id: 2, postId: 1, languageCode: 'th', title: 'Thai schedule', slug: 'shared-url', status: 'SCHEDULED' },
      ]),
      post(2, [{ id: 3, postId: 2, languageCode: 'en', title: 'Scheduled story', slug: 'shared-url', status: 'SCHEDULED' }]),
      post(3, [{ id: 4, postId: 3, languageCode: 'en', title: 'Draft', slug: 'draft-url', status: 'DRAFT' }]),
      post(4, [{ id: 5, postId: 4, languageCode: 'en', title: 'Live story', slug: 'unique-url', status: 'PUBLISHED' }]),
    ])

    expect(conflicts).toEqual([{
      slug: 'shared-url',
      claims: [
        { postId: 1, languageCode: 'en', title: 'Live story', slug: 'shared-url', status: 'PUBLISHED' },
        { postId: 1, languageCode: 'th', title: 'Thai schedule', slug: 'shared-url', status: 'SCHEDULED' },
        { postId: 2, languageCode: 'en', title: 'Scheduled story', slug: 'shared-url', status: 'SCHEDULED' },
      ],
    }])
  })

  it('supports the single-variant list response and ignores unique schedules', () => {
    const onlyPost = post(8, [{
      id: 8, postId: 8, languageCode: 'en', title: 'Scheduled once', slug: 'single-url', status: 'SCHEDULED',
    }])
    onlyPost.variants = undefined

    expect(findScheduledSlugConflicts([onlyPost])).toEqual([])
  })
})
