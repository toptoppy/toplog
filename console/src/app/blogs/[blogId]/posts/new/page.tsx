'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { ChevronLeft, Command } from 'lucide-react'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { Spinner } from '@astryxdesign/core/Spinner'
import TipTapEditor from '@/components/editor/TipTapEditor'
import KeyboardShortcutsModal from '@/components/posts/KeyboardShortcutsModal'
import PublishStoryDialog from '@/components/posts/PublishStoryDialog'
import StudioRecoveryDialog from '@/components/posts/StudioRecoveryDialog'
import StoryTitle from '@/components/posts/StoryTitle'
import { api, ApiError } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { SUPPORTED_LANGUAGES } from '@/lib/constants'
import { publicBlogUrl } from '@/lib/public-blog-url'
import {
  newPostDraftStorageKey, postStudioDraftStorageKey, queueDraftWrite, readLocalDraft, studioPostSettings, studioVersion,
  studioSubtitle, suggestedStorySlug, workingSlug, writeLocalDraft, type RecoveryDraft,
} from '@/lib/studio-draft'
import type { Blog, Post, PostStatus, PostVariant, StudioDraftContent, StudioVersion, Tag } from '@/lib/types'

type NewDraft = StudioDraftContent & { languageCode: string }
type AccountDraft = { postId: number; version: StudioVersion; postSettingsVersion?: string }
type DraftRecovery = Partial<NewDraft> & { draftKey?: string; account?: AccountDraft; firstSubmission?: NewDraft }

const emptyDraft: NewDraft = {
  title: '', slug: '', subtitle: '', description: '', contentHtml: '', contentJson: '{}', languageCode: 'en',
  postSettings: { isFeatured: false, isPage: false, tagIds: [] },
}

const sortedTagIds = (ids?: number[]) => [...new Set(ids ?? [])].sort((left, right) => left - right)

export default function NewPostPage() {
  const blogId = Number(useParams().blogId)
  const { user, loading } = useAuth()
  if (loading) return <div className="flex min-h-48 items-center justify-center"><Spinner aria-label="Loading account" /></div>
  if (!user) return <div className="mx-auto max-w-5xl px-4 py-6"><Banner status="error" title="Sign in to create a story." container="section" /></div>
  return <NewPostWriter key={`${blogId}:${user.id}`} blogId={blogId} userId={user.id} />
}

function NewPostWriter({ blogId, userId }: { blogId: number; userId: number }) {
  const router = useRouter()
  const storageKey = newPostDraftStorageKey(blogId, userId)
  const [blog, setBlog] = useState<Blog | null>(null)
  const [tagCatalog, setTagCatalog] = useState<Tag[]>([])
  const [tagError, setTagError] = useState('')
  const [draft, setDraft] = useState(emptyDraft)
  const [draftKey, setDraftKey] = useState('')
  const [editorKey, setEditorKey] = useState(0)
  const [restored, setRestored] = useState(false)
  const [account, setAccount] = useState<AccountDraft>()
  const accountRef = useRef<AccountDraft | undefined>(undefined)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'dirty' | 'saving' | 'saved' | 'error'>('idle')
  const [busy, setBusy] = useState(false)
  const [handoffFailed, setHandoffFailed] = useState(false)
  const [error, setError] = useState('')
  const [review, setReview] = useState(false)
  const [showShortcutsModal, setShowShortcutsModal] = useState(false)
  const [replayConflict, setReplayConflict] = useState<{ post: Post; variant: PostVariant } | null>(null)
  const replayBlocked = useRef(false)
  const [showReplayComparison, setShowReplayComparison] = useState(false)
  const compareTrigger = useRef<HTMLButtonElement>(null)
  const [editorMode, setEditorMode] = useState<'edit' | 'preview'>('edit')
  const [readingMinutes, setReadingMinutes] = useState(1)
  const queue = useRef(Promise.resolve())
  const lastSaved = useRef('')
  const firstSubmission = useRef<NewDraft | null>(null)
  const snapshot = JSON.stringify(draft)
  const latestDraft = useRef({ draft, snapshot })
  const explicitAction = useRef(false)
  const leaving = useRef(false)
  const currentDraftKey = useRef('')
  const hasStory = Boolean(draft.title.trim() || (draft.contentHtml && draft.contentHtml !== '<p></p>'))

  useEffect(() => {
    let active = true
    const recovery = readLocalDraft<DraftRecovery>(storageKey)
    const key = recovery?.draftKey || crypto.randomUUID()
    currentDraftKey.current = key
    setDraftKey(key)
    const restoredAccount = recovery?.account
    firstSubmission.current = recovery?.firstSubmission ?? null
    accountRef.current = restoredAccount
    setAccount(restoredAccount)
    setRestored(Boolean(recovery && (recovery.title || recovery.contentHtml)))

    api.blogs.get(blogId).then(result => {
      if (!active) return
      setDraft({
        ...emptyDraft,
        title: recovery?.title ?? '',
        slug: recovery?.slug ?? '',
        subtitle: recovery?.subtitle ?? '',
        description: recovery?.description ?? '',
        contentHtml: recovery?.contentHtml ?? '',
        contentJson: recovery?.contentJson ?? '{}',
        languageCode: recovery?.languageCode || result.defaultLanguage || emptyDraft.languageCode,
        postSettings: recovery?.postSettings ?? emptyDraft.postSettings,
        scheduledAt: recovery?.scheduledAt ?? null,
      })
      setBlog(result)
    }).catch((failure: Error) => { if (active) setError(failure.message) })
    api.tags.list(blogId).then(result => {
      if (active) setTagCatalog(result)
    }).catch((failure: Error) => {
      if (active) setTagError(failure.message || 'Tags could not be loaded. You can still publish without tags.')
    })
    return () => { active = false }
  }, [blogId, storageKey])

  useLayoutEffect(() => {
    latestDraft.current = { draft, snapshot }
  }, [draft, snapshot])

  useEffect(() => {
    if (!blog || !draftKey || leaving.current) return
    writeLocalDraft(storageKey, hasStory || account ? {
      ...draft, draftKey, account, firstSubmission: firstSubmission.current ?? undefined,
    } satisfies DraftRecovery : null)
  }, [account, blog, draft, draftKey, hasStory, snapshot, storageKey])

  const ensureAccountDraft = async (value: NewDraft): Promise<AccountDraft | undefined> => {
    if (accountRef.current) return accountRef.current
    // An ambiguous failure may still have created this story. Retry the same request and key.
    const original = firstSubmission.current ?? value
    firstSubmission.current = original
    const recovery = readLocalDraft<DraftRecovery>(storageKey)
    writeLocalDraft(storageKey, { ...(recovery ?? value), draftKey, firstSubmission: original } satisfies DraftRecovery)
    const { postSettings, ...initial } = original
    const post = await api.posts.create(blogId, {
      ...initial,
      isFeatured: postSettings?.isFeatured,
      isPage: postSettings?.isPage,
      featuredImageUrl: postSettings?.featuredImageUrl || undefined,
      tagIds: postSettings?.tagIds,
      studioDraftKey: draftKey,
      status: 'DRAFT',
    })
    const variant = post.variants.find(item => item.languageCode === original.languageCode)
    if (!variant) {
      throw new Error('The account draft has a different language. Open it from Posts.')
    }
    const saved = { postId: post.id, version: studioVersion(variant), postSettingsVersion: post.updatedAt }
    // A replay returns the existing draft, which may be older than this browser's recovery copy.
    const serverDraft = variant.studioDraft?.content
    const serverSettings = { ...studioPostSettings(post), ...serverDraft?.postSettings }
    const serverHasOriginal = (serverDraft?.title ?? variant.title) === original.title.trim() &&
      (serverDraft?.slug ?? workingSlug(variant)) === original.slug.trim().toLowerCase() &&
      studioSubtitle(serverDraft, variant.subtitle).trim() === (original.subtitle ?? '').trim() &&
      (serverDraft?.description ?? variant.description ?? '') === original.description &&
      (serverDraft?.contentHtml ?? variant.contentHtml) === original.contentHtml &&
      (serverDraft?.contentJson ?? variant.contentJson) === original.contentJson &&
      Boolean(serverSettings.isFeatured) === Boolean(postSettings?.isFeatured) &&
      Boolean(serverSettings.isPage) === Boolean(postSettings?.isPage) &&
      (serverSettings.featuredImageUrl ?? '') === (postSettings?.featuredImageUrl ?? '') &&
      JSON.stringify(sortedTagIds(serverSettings.tagIds)) === JSON.stringify(sortedTagIds(postSettings?.tagIds))
    if (!serverHasOriginal || post.variants.some(item => item.status !== 'DRAFT')) {
      replayBlocked.current = true
      setReplayConflict({ post, variant })
      setReview(false)
      return
    }
    lastSaved.current = JSON.stringify(original)
    accountRef.current = saved
    setAccount(saved)
    return saved
  }

  const writeDraft = (transition: PostStatus = 'DRAFT', nextScheduledAt?: string) => queueDraftWrite(queue, async () => {
    if (leaving.current || draftKey !== currentDraftKey.current || replayBlocked.current) return
    setSaveStatus('saving')
    setError('')
    try {
      const saved = await ensureAccountDraft(draft)
      if (!saved) {
        setSaveStatus('error')
        return
      }
      if (transition !== 'DRAFT' || lastSaved.current !== snapshot) {
        const { languageCode, ...fields } = draft
        const variant = await api.posts.updateVariant(blogId, saved.postId, languageCode, {
          ...fields,
          slug: transition !== 'DRAFT' ? draft.slug.trim() || suggestedStorySlug(draft.title, saved.postId, languageCode) : draft.slug,
          status: transition,
          scheduledAt: transition === 'SCHEDULED' ? nextScheduledAt : null,
          studioVersion: saved.version,
          studioAutosave: transition === 'DRAFT',
          postSettingsVersion: saved.postSettingsVersion,
        })
        const updated = {
          postId: saved.postId, version: studioVersion(variant),
          postSettingsVersion: variant.postSettingsVersion ?? saved.postSettingsVersion,
        }
        accountRef.current = updated
        setAccount(updated)
        if (transition !== 'DRAFT') {
          leaving.current = true
          const latest = latestDraft.current
          if (latest.snapshot !== snapshot) {
            const { languageCode, ...newerContent } = latest.draft
            const recovery: RecoveryDraft = {
              version: updated.version,
              settingsVersion: updated.postSettingsVersion,
              settingsBase: { ...studioPostSettings(null), ...draft.postSettings },
              content: {
                ...newerContent,
                slug: newerContent.slug === draft.slug ? variant.slug : newerContent.slug,
                scheduledAt: variant.scheduledAt,
                publishedAt: variant.publishedAt,
              },
            }
            const editorKey = postStudioDraftStorageKey(blogId, saved.postId, languageCode, userId)
            if (readLocalDraft(editorKey) || !writeLocalDraft(editorKey, recovery)) {
              setSaveStatus('error')
              setReview(false)
              setHandoffFailed(true)
              setError('The story was saved, but your newer edits could not be moved to the saved story. Copy them before leaving this page.')
              return
            }
          }
        }
      }
      lastSaved.current = snapshot
      setSaveStatus(latestDraft.current.snapshot === snapshot ? 'saved' : 'dirty')
      return saved.postId
    } catch (failure) {
      setSaveStatus('error')
      if (failure instanceof ApiError && failure.status === 409 && accountRef.current) {
        try {
          const post = await api.posts.get(blogId, accountRef.current.postId)
          const variant = post.variants.find(item => item.languageCode === draft.languageCode)
          if (variant) {
            replayBlocked.current = true
            setReplayConflict({ post, variant })
            setShowReplayComparison(false)
            setError('')
            return
          }
        } catch {
          // Keep the original conflict visible if the latest account copy cannot be loaded.
        }
      }
      setError(failure instanceof Error ? failure.message : 'Could not save this draft.')
    }
  })

  useEffect(() => {
    if (leaving.current || !blog || !hasStory || !draftKey || busy || replayConflict || snapshot === lastSaved.current) return
    setSaveStatus('dirty')
    const timer = window.setTimeout(() => { void writeDraft() }, 1800)
    return () => window.clearTimeout(timer)
  }, [blog, busy, draftKey, hasStory, replayConflict, snapshot])

  const complete = async (transition: PostStatus = 'DRAFT', nextScheduledAt?: string) => {
    if (leaving.current || explicitAction.current || replayConflict || (!hasStory && !accountRef.current)) return
    explicitAction.current = true
    setBusy(true)
    let navigating = false
    try {
      const postId = await writeDraft(transition, nextScheduledAt)
      if (postId && (transition !== 'DRAFT' || latestDraft.current.snapshot === snapshot)) {
        leaving.current = true
        writeLocalDraft(storageKey, null)
        router.push(`/blogs/${blogId}/posts/${postId}?lang=${encodeURIComponent(draft.languageCode)}`)
        navigating = true
      }
    } finally {
      if (!navigating) setBusy(false)
      explicitAction.current = false
    }
  }

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.shiftKey || !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== 's') return
      event.preventDefault()
      if (!review) void complete()
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  })

  const startAnother = () => {
    const key = crypto.randomUUID()
    currentDraftKey.current = key
    accountRef.current = undefined
    firstSubmission.current = null
    lastSaved.current = ''
    setAccount(undefined)
    setDraftKey(key)
    setDraft({ ...emptyDraft, languageCode: blog?.defaultLanguage || 'en' })
    setEditorKey(value => value + 1)
    setEditorMode('edit')
    setSaveStatus('idle')
    setRestored(false)
    setError('')
    setReplayConflict(null)
    replayBlocked.current = false
    setShowReplayComparison(false)
    writeLocalDraft(storageKey, null)
  }

  if (!blog) {
    return <div className="mx-auto flex min-h-48 max-w-5xl items-center justify-center px-4">
      {error ? <Banner status="error" title={error} container="section" /> : <Spinner aria-label="Loading editor" />}
    </div>
  }

  const assumedSlug = account ? suggestedStorySlug(draft.title, account.postId, draft.languageCode) : ''
  const canPublish = blog.memberRole !== 'AUTHOR'

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-console-line pb-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button label="Back to Posts" variant="ghost" icon={<ChevronLeft size={16} aria-hidden="true" />}
            href={`/blogs/${blogId}/posts`} as={Link} />
          <span role="status" className="text-sm text-console-muted">
            {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'saved' ? 'Draft saved' :
              saveStatus === 'error' ? 'Couldn’t save' : saveStatus === 'dirty' ? 'Unsaved changes' : 'Draft'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button label="Keyboard shortcuts" variant="ghost" icon={<Command size={16} aria-hidden="true" />}
            onClick={() => setShowShortcutsModal(true)} />
          <Button label={editorMode === 'edit' ? 'Preview' : 'Back to editing'} variant="ghost"
            onClick={() => setEditorMode(editorMode === 'edit' ? 'preview' : 'edit')} />
          <Button label="Save Draft" variant="secondary" isDisabled={busy || handoffFailed || !hasStory || Boolean(replayConflict)} onClick={() => void complete()} />
          <Button label="Publish" variant="primary" isDisabled={!canPublish || busy || handoffFailed || !draft.title.trim() || Boolean(replayConflict)} onClick={() => {
            setError('')
            setReview(true)
          }} />
        </div>
      </header>
      {!canPublish && <p role="status" className="text-sm text-console-muted">An editor must review and publish this story.</p>}

      {error && !review && <Banner status="error" title={error} container="section" />}
      {restored && !handoffFailed && (
        <Banner status="info" title="Restored your draft." container="section" endContent={
          <Button label={account ? 'Start another draft' : 'Discard restored draft'} variant="ghost" size="sm"
            isDisabled={saveStatus === 'saving' || busy} onClick={startAnother} />
        } />
      )}
      {account && !restored && !handoffFailed && (
        <Button label="Start another draft" variant="ghost" size="sm" isDisabled={saveStatus === 'saving' || busy}
          onClick={startAnother} />
      )}
      {account && error && !review && (
        <Button label="Open saved draft" variant="secondary" size="sm"
          href={`/blogs/${blogId}/posts/${account.postId}?lang=${encodeURIComponent(draft.languageCode)}`} as={Link} />
      )}
      {replayConflict && (
        <Banner status="warning" title="The account draft differs from this browser’s copy. Compare versions before saving."
          container="section" endContent={<Button ref={compareTrigger} label="Compare versions" variant="secondary"
            onClick={() => setShowReplayComparison(true)} />} />
      )}

      <div className="editor-writing-title" inert={busy}>
        <StoryTitle title={draft.title} subtitle={draft.subtitle ?? ''} languageCode={draft.languageCode}
          preview={editorMode === 'preview'} onChange={title => setDraft(value => ({ ...value, title }))}
          onSubtitleChange={subtitle => setDraft(value => ({ ...value, subtitle }))} />
        {editorMode === 'edit' && (
          <div className="mt-3 flex flex-wrap items-start gap-4 text-sm text-console-muted">
            <label className="flex items-center gap-2">
              Language
              <select value={draft.languageCode} disabled={Boolean(account) || Boolean(firstSubmission.current) || saveStatus === 'saving' || busy}
                onChange={event => setDraft(value => ({ ...value, languageCode: event.target.value }))}
                className="rounded-inner border border-console-line bg-console-panel px-2 py-1 text-console-ink">
                {SUPPORTED_LANGUAGES.map(language => <option key={language.code} value={language.code}>{language.code.toUpperCase()}</option>)}
              </select>
            </label>
            <details className="py-1">
              <summary className="cursor-pointer">Post options</summary>
              <div className="mt-2 space-y-2">
                <CheckboxInput label="Featured post" value={draft.postSettings?.isFeatured ?? false} htmlName="isFeatured"
                  onChange={isFeatured => setDraft(value => ({ ...value, postSettings: { ...value.postSettings, isFeatured } }))} />
                <CheckboxInput label="Static page" value={draft.postSettings?.isPage ?? false} htmlName="isPage"
                  onChange={isPage => setDraft(value => ({ ...value, postSettings: { ...value.postSettings, isPage } }))} />
              </div>
            </details>
          </div>
        )}
      </div>

      <div inert={busy}>
        <TipTapEditor
          key={editorKey}
          content={draft.contentHtml}
          embedded
          writingLayout
          blogId={blogId}
          languageCode={draft.languageCode}
          mode={editorMode}
          onModeChange={setEditorMode}
          featuredImageUrl={draft.postSettings?.featuredImageUrl}
          previewTitle={draft.title}
          previewSubtitle={draft.subtitle}
          previewSlug={draft.slug || assumedSlug}
          previewPostId={account?.postId}
          previewIsFeatured={draft.postSettings?.isFeatured}
          previewIsPage={draft.postSettings?.isPage}
          previewTagIds={draft.postSettings?.tagIds}
          previewDescription={draft.description}
          onWordCountChange={(_words, minutes) => setReadingMinutes(minutes)}
          onUseImageAsCover={featuredImageUrl => setDraft(value => ({
            ...value, postSettings: { ...value.postSettings, featuredImageUrl },
          }))}
          publicPostUrl={`${publicBlogUrl(blog, window.location)}/${draft.slug || assumedSlug}`}
          onChange={(contentHtml, contentJson) => setDraft(value => ({ ...value, contentHtml, contentJson }))}
        />
      </div>
      {review && !replayConflict && (
        <PublishStoryDialog
          title={draft.title} slug={draft.slug} suggestedSlug={assumedSlug} language={draft.languageCode} busy={busy}
          featuredImageUrl={draft.postSettings?.featuredImageUrl ?? undefined}
          tags={tagCatalog.filter(tag => draft.postSettings?.tagIds?.includes(tag.id)).map(tag => tag.name)}
          tagOptions={tagCatalog} selectedTagIds={draft.postSettings?.tagIds ?? []} tagError={tagError}
          description={draft.description}
          scheduledAt={draft.scheduledAt}
          updating={false} error={error}
          onSlugChange={slug => { setError(''); setDraft(value => ({ ...value, slug })) }}
          onDescriptionChange={description => setDraft(value => ({ ...value, description }))}
          onTagIdsChange={tagIds => setDraft(value => ({
            ...value, postSettings: { ...value.postSettings, tagIds },
          }))}
          onFeaturedImageUrlChange={featuredImageUrl => setDraft(value => ({
            ...value, postSettings: { ...value.postSettings, featuredImageUrl },
          }))}
          onClose={() => setReview(false)}
          onPreview={() => { setReview(false); setEditorMode('preview') }}
          onSchedule={scheduledAt => void complete('SCHEDULED', scheduledAt)}
          onConfirm={() => void complete('PUBLISHED')}
        />
      )}
      {replayConflict && showReplayComparison && (
        <StudioRecoveryDialog browserDraft={draft} languageCode={draft.languageCode}
          keepAsNew={Boolean(replayConflict.variant.studioDraft || replayConflict.post.variants.some(item => item.status !== 'DRAFT'))}
          savedDraft={replayConflict.variant.studioDraft?.content ?? replayConflict.variant}
          browserSettings={draft.postSettings}
          savedSettings={{ ...studioPostSettings(replayConflict.post), ...replayConflict.variant.studioDraft?.content.postSettings }}
          onKeep={() => {
            const { post, variant } = replayConflict
            if (variant.studioDraft || post.variants.some(item => item.status !== 'DRAFT')) {
              const key = crypto.randomUUID()
              currentDraftKey.current = key
              accountRef.current = undefined
              setAccount(undefined)
              firstSubmission.current = null
              lastSaved.current = ''
              setDraftKey(key)
            } else {
              const accepted = { postId: post.id, version: studioVersion(variant), postSettingsVersion: post.updatedAt }
              accountRef.current = accepted
              setAccount(accepted)
            }
            replayBlocked.current = false
            setReplayConflict(null)
            setShowReplayComparison(false)
          }}
          onUseSaved={() => {
            leaving.current = true
            writeLocalDraft(storageKey, null)
            router.push(`/blogs/${blogId}/posts/${replayConflict.post.id}?lang=${encodeURIComponent(replayConflict.variant.languageCode)}`)
          }}
          onClose={() => { setShowReplayComparison(false); requestAnimationFrame(() => compareTrigger.current?.focus()) }} />
      )}
      <KeyboardShortcutsModal isOpen={showShortcutsModal} onClose={() => setShowShortcutsModal(false)} />
    </div>
  )
}
