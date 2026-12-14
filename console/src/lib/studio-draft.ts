import type { Post, PostVariant, StudioDraftContent, StudioVersion, UpdatePostBaseInput } from './types'

export type RecoveryDraft = {
  version: StudioVersion
  content: StudioDraftContent
  settingsBase?: UpdatePostBaseInput
  settingsVersion?: string
}

export function newPostDraftStorageKey(blogId: number, userId: number) {
  return `toplog_new_draft_${blogId}_user_${userId}`
}

export function postStudioDraftStorageKey(blogId: number, postId: number, languageCode: string, userId: number) {
  return `toplog_studio_draft_${blogId}_${postId}_${languageCode.trim().toLowerCase()}_user_${userId}`
}

export function studioVersion(variant: PostVariant): StudioVersion {
  return { updatedAt: variant.updatedAt, draftRevision: variant.studioDraft?.revision ?? null }
}

export function studioSubtitle(
  draftContent: Pick<StudioDraftContent, 'subtitle'> | null | undefined,
  variantSubtitle?: string | null,
) {
  return draftContent ? draftContent.subtitle ?? '' : variantSubtitle ?? ''
}

export function sameStudioVersion(first: StudioVersion, second: StudioVersion) {
  return first.updatedAt === second.updatedAt && (first.draftRevision ?? null) === (second.draftRevision ?? null)
}

export function studioPostSettings(post: Post | null): UpdatePostBaseInput {
  return {
    isFeatured: post?.isFeatured ?? false,
    isPage: post?.isPage ?? false,
    featuredImageUrl: post?.featuredImageUrl ?? '',
    canonicalUrl: post?.canonicalUrl ?? '',
    seriesSlug: post?.seriesSlug ?? '',
    seriesTitle: post?.seriesTitle ?? '',
    seriesOrder: post?.seriesOrder ?? null,
    tagIds: post?.tags?.map(tag => tag.id) ?? [],
  }
}

export function studioSettingsDelta(base: UpdatePostBaseInput, edited?: UpdatePostBaseInput): UpdatePostBaseInput | undefined {
  if (!edited) return undefined
  const delta: UpdatePostBaseInput = {}
  for (const key of ['isFeatured', 'isPage'] as const) {
    if (edited[key] !== undefined && edited[key] !== base[key]) delta[key] = edited[key]
  }
  for (const key of ['featuredImageUrl', 'canonicalUrl'] as const) {
    if (edited[key] !== undefined && (edited[key] ?? '') !== (base[key] ?? '')) delta[key] = edited[key] ?? ''
  }
  if (edited.seriesSlug !== undefined &&
      ((edited.seriesSlug ?? '') !== (base.seriesSlug ?? '') ||
       (edited.seriesTitle ?? '') !== (base.seriesTitle ?? '') || (edited.seriesOrder ?? null) !== (base.seriesOrder ?? null))) {
    delta.seriesSlug = edited.seriesSlug ?? ''
    delta.seriesTitle = edited.seriesTitle ?? ''
    delta.seriesOrder = edited.seriesOrder ?? null
  }
  if (edited.tagIds && (edited.tagIds.length !== base.tagIds?.length || edited.tagIds.some(id => !base.tagIds?.includes(id)))) {
    delta.tagIds = edited.tagIds
  }
  return Object.keys(delta).length ? delta : undefined
}

export function studioSettingsForSave(
  base: UpdatePostBaseInput,
  edited?: UpdatePostBaseInput,
  cancellingSchedule = false,
): UpdatePostBaseInput | undefined {
  // A cancellation merges settings into a previously saved private copy on the server.
  // Send the full snapshot so values reverted to the shared baseline clear that copy.
  return cancellingSchedule ? edited : studioSettingsDelta(base, edited)
}

export function workingSlug(variant: PostVariant) {
  return variant.status === 'DRAFT' && variant.slug === `draft-${variant.postId}-${variant.languageCode}`
    ? ''
    : variant.slug
}

export function suggestedStorySlug(title: string, postId: number, language: string) {
  const words = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 200).replace(/-$/, '')
  return `${words || 'story'}-${postId}-${language}`
}

export function readLocalDraft<T>(key: string): T | null {
  try {
    const value = localStorage.getItem(key)
    return value ? JSON.parse(value) : null
  } catch {
    return null
  }
}

export function writeLocalDraft(key: string, draft: unknown) {
  try {
    if (draft === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(draft))
    return true
  } catch {
    return false
  }
}

export function queueDraftWrite<T>(queue: { current: Promise<void> }, write: () => Promise<T>) {
  const result = queue.current.then(write)
  queue.current = result.then(() => undefined, () => undefined)
  return result
}
