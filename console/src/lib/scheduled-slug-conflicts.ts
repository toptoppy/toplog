import type { PostListItem, PostStatus, PostVariantSummary } from './types'

export interface ScheduledSlugClaim {
  postId: number
  languageCode: string
  title: string
  slug: string
  status: PostStatus
}

export interface ScheduledSlugConflict {
  slug: string
  claims: ScheduledSlugClaim[]
}

export function findScheduledSlugConflicts(posts: PostListItem[]): ScheduledSlugConflict[] {
  const claimsBySlug = new Map<string, ScheduledSlugClaim[]>()
  for (const post of posts) {
    const variants: (PostVariantSummary | NonNullable<PostListItem['variant']>)[] =
      post.variants?.length ? post.variants : post.variant ? [post.variant] : []
    for (const variant of variants) {
      if (variant.status !== 'PUBLISHED' && variant.status !== 'SCHEDULED') continue
      const claims = claimsBySlug.get(variant.slug) ?? []
      claims.push({
        postId: post.id,
        languageCode: variant.languageCode,
        title: variant.title,
        slug: variant.slug,
        status: variant.status,
      })
      claimsBySlug.set(variant.slug, claims)
    }
  }

  return Array.from(claimsBySlug, ([slug, claims]) => ({ slug, claims }))
    .filter(({ claims }) => claims.length > 1 && claims.some(claim => claim.status === 'SCHEDULED'))
    .sort((left, right) => left.slug.localeCompare(right.slug))
}
