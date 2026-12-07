import type { PostSeriesFields } from './types'

export interface SeriesForm {
  slug: string
  title: string
  order: string
}

export function seriesFormFromPost(post?: PostSeriesFields | null): SeriesForm {
  return {
    slug: post?.seriesSlug ?? '',
    title: post?.seriesTitle ?? '',
    order: post?.seriesOrder == null ? '' : String(post.seriesOrder),
  }
}

export function parseSeriesOrder(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null
  const order = Number(value)
  return order >= 1 && order <= 2_147_483_647 ? order : null
}

export function changedSeriesFields(form: SeriesForm, post?: PostSeriesFields | null): PostSeriesFields {
  const before = seriesFormFromPost(post)
  const slug = form.slug.trim().toLowerCase()
  const title = form.title.trim()
  const order = parseSeriesOrder(form.order)
  if (!slug) {
    if (title || form.order.trim()) throw new Error('Enter a series URL slug or clear the series fields.')
    return before.slug ? { seriesSlug: '' } : {}
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 255) {
    throw new Error('Use letters, numbers, and single hyphens for the series URL slug.')
  }
  if (!title || title.length > 255) throw new Error('Enter a series title of 1–255 characters.')
  if (form.order.trim() && order === null) throw new Error('Enter a positive whole number for series order.')
  if (slug === before.slug && title === before.title && (order?.toString() ?? '') === before.order) return {}
  return { seriesSlug: slug, seriesTitle: title, seriesOrder: order }
}
