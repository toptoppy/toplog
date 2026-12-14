import { describe, expect, it } from 'vitest'
import {
  newPostDraftStorageKey, postStudioDraftStorageKey, studioSettingsForSave, studioSubtitle,
} from './studio-draft'

describe('Studio browser draft storage keys', () => {
  it('isolates a new-post recovery copy by blog and signed-in user', () => {
    expect(newPostDraftStorageKey(7, 12)).toBe('toplog_new_draft_7_user_12')
    expect(newPostDraftStorageKey(7, 12)).not.toBe(newPostDraftStorageKey(7, 13))
    expect(newPostDraftStorageKey(7, 12)).not.toBe(newPostDraftStorageKey(8, 12))
  })

  it('isolates an edit recovery copy by post, language, and signed-in user', () => {
    expect(postStudioDraftStorageKey(7, 21, 'EN', 12)).toBe('toplog_studio_draft_7_21_en_user_12')
    expect(postStudioDraftStorageKey(7, 21, 'en', 12)).not.toBe(postStudioDraftStorageKey(7, 21, 'en', 13))
  })

  it('sends reverted cover and tag values when cancelling a scheduled variant', () => {
    const shared = { featuredImageUrl: 'https://images.example.test/live.jpg', tagIds: [4, 9] }
    expect(studioSettingsForSave(shared, shared, true)).toEqual(shared)
    expect(studioSettingsForSave(shared, shared)).toBeUndefined()
  })

  it('treats a cleared private subtitle as intentional instead of falling back to the variant', () => {
    expect(studioSubtitle({ subtitle: null }, 'Published subtitle')).toBe('')
    expect(studioSubtitle(undefined, 'Published subtitle')).toBe('Published subtitle')
    expect(studioSubtitle({ subtitle: 'Private subtitle' }, 'Published subtitle')).toBe('Private subtitle')
  })
})
