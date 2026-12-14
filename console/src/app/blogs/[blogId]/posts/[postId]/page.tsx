'use client'

import { useEffect, useState, useRef } from 'react'
import Link from 'next/link'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { api, ApiError, type TranslationPreview } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { publicBlogUrl } from '@/lib/public-blog-url'
import { usePostContentPreview } from '@/lib/usePostContentPreview'
import { parseSeriesOrder, seriesFormFromPost } from '@/lib/post-series'
import {
  postStudioDraftStorageKey, queueDraftWrite, readLocalDraft, sameStudioVersion, studioPostSettings, studioSettingsDelta,
  studioSettingsForSave, studioSubtitle, studioVersion, suggestedStorySlug, workingSlug, writeLocalDraft,
  type RecoveryDraft,
} from '@/lib/studio-draft'
import { isThaiLanguage, thaiBodyCharacterCount, writingMetricsLabel } from '@/lib/thai-publishing'
import { useFocusReturn } from '@/lib/use-focus-return'
import {
  Blog, Post, PostStatus, PostVariant, PostRevision, AiStatus, StudioDraftContent, StudioVersion, Tag, UpdatePostBaseInput,
} from '@/lib/types'
import { SUPPORTED_LANGUAGES, isLanguageSupported, getLanguageOption } from '@/lib/constants'
import TipTapEditor from '@/components/editor/TipTapEditor'
import PostSettingsDrawer from '@/components/posts/PostSettingsDrawer'
import AddLanguageModal from '@/components/posts/AddLanguageModal'
import AiTranslateModal from '@/components/posts/AiTranslateModal'
import AiTagPicker from '@/components/posts/AiTagPicker'
import WritingStylePanel from '@/components/posts/WritingStylePanel'
import SendNewsletterModal from '@/components/posts/SendNewsletterModal'
import PostRevisionsModal from '@/components/posts/PostRevisionsModal'
import SeoPreviewModal from '@/components/posts/SeoPreviewModal'
import KeyboardShortcutsModal from '@/components/posts/KeyboardShortcutsModal'
import PublishChecklistPopover from '@/components/posts/PublishChecklistPopover'
import PublishStoryDialog from '@/components/posts/PublishStoryDialog'
import StudioRecoveryDialog from '@/components/posts/StudioRecoveryDialog'
import StoryTitle from '@/components/posts/StoryTitle'
import {
  ChevronLeft,
  Save,
  Send,
  Plus,
  ExternalLink,
  Trash2,
  Globe,
  Star,
  Settings as SettingsIcon,
  Image as ImageIcon,
  Sparkles,
  Mail,
  Clock,
  History,
  RotateCcw,
  X,
  ArrowRight,
  Command,
  CheckSquare,
  FileDown,
  Columns,
  Copy,
  Check,
} from 'lucide-react'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { IconButton } from '@astryxdesign/core/IconButton'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Spinner } from '@astryxdesign/core/Spinner'

type WritingSession = {
  language: string
  version: StudioVersion
  storesEditsPrivately: boolean
  recoveryKey: string
  saved: string
  latest: string
  settingsBase: UpdatePostBaseInput
  settingsVersion?: string
  conflicted: boolean
}

export default function PostStudioPage() {
  const params = useParams()
  const blogId = Number(params.blogId)
  const postId = Number(params.postId)
  const { user, loading: authLoading } = useAuth()
  if (authLoading) return <div className="flex h-96 items-center justify-center"><Spinner size="md" aria-label="Loading account" /></div>
  if (!user) return <div className="mx-auto max-w-5xl px-4 py-6"><Banner status="error" title="Sign in to edit this story." container="section" /></div>
  return <PostStudioWriter key={`${blogId}:${postId}:${user.id}`} blogId={blogId} postId={postId} userId={user.id} />
}

function PostStudioWriter({ blogId, postId, userId }: { blogId: number; postId: number; userId: number }) {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [blog, setBlog] = useState<Blog | null>(null)
  const [post, setPost] = useState<Post | null>(null)
  const [loading, setLoading] = useState(true)

  // Active Variant State
  const [activeLang, setActiveLang] = useState<string>('en')
  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [subtitle, setSubtitle] = useState('')
  const [description, setDescription] = useState('')
  const [contentHtml, setContentHtml] = useState('')
  const [contentJson, setContentJson] = useState('{}')
  const [status, setStatus] = useState<PostStatus>('DRAFT')

  // Base Post Settings State
  const [isFeatured, setIsFeatured] = useState(false)
  const [isPage, setIsPage] = useState(false)
  const [featuredImageUrl, setFeaturedImageUrl] = useState('')
  const [canonicalUrl, setCanonicalUrl] = useState('')
  const [series, setSeries] = useState(() => seriesFormFromPost())
  const [showSettingsSidebar, setShowSettingsSidebar] = useState(false)
  const [showSeoPreviewModal, setShowSeoPreviewModal] = useState(false)

  // Add Variant Modal State
  const [showAddLangModal, setShowAddLangModal] = useState(false)
  const [newLangCode, setNewLangCode] = useState('')
  const [isSplitMode, setIsSplitMode] = useState(false)
  const [copiedSource, setCopiedSource] = useState(false)

  // AI Assistant State
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null)
  const [showAiTranslateModal, setShowAiTranslateModal] = useState(false)
  const [targetAiLang, setTargetAiLang] = useState('')
  const [translating, setTranslating] = useState(false)
  const [translationPreview, setTranslationPreview] = useState<TranslationPreview | null>(null)
  const [translationSource, setTranslationSource] = useState<{
    languageCode: string
    title: string
    subtitle: string
    slug: string
    description: string
    contentHtml: string
  } | null>(null)
  const [translationError, setTranslationError] = useState('')
  const [draftTagIds, setDraftTagIds] = useState<number[] | undefined>(undefined)
  const [tagCatalog, setTagCatalog] = useState<Tag[]>([])
  const tagsById = useRef(new Map<number, Tag>())
  const [generatingSeo, setGeneratingSeo] = useState(false)
  const [seoSuggestions, setSeoSuggestions] = useState<{
    languageCode: string
    sourceTitle: string
    sourceBody: string
    titles: string[]
    metaDescription: string
    tags: string[]
  } | null>(null)

  // Newsletter Dispatch State
  const [showNewsletterModal, setShowNewsletterModal] = useState(false)
  const [newsletterSubject, setNewsletterSubject] = useState('')
  const [sendingNewsletter, setSendingNewsletter] = useState(false)

  // Scheduling & Publishing Date State
  const [scheduledAt, setScheduledAt] = useState<string | null>(null)
  const [publishedAt, setPublishedAt] = useState<string | null>(null)

  // Revision History State
  const [showRevisionsModal, setShowRevisionsModal] = useState(false)
  const [revisions, setRevisions] = useState<PostRevision[]>([])
  const [loadingRevisions, setLoadingRevisions] = useState(true)
  const [revisionError, setRevisionError] = useState('')
  const [revisionAttempt, setRevisionAttempt] = useState(0)
  const [revisionsLanguage, setRevisionsLanguage] = useState<string>()
  const [selectedRevision, setSelectedRevision] = useState<PostRevision | null>(null)
  const [restoringRevision, setRestoringRevision] = useState(false)
  const toolsSummaryRef = useRef<HTMLElement>(null)
  useFocusReturn(showRevisionsModal, toolsSummaryRef)

  // Auto-Save & Writing Metrics State
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'unsaved' | 'saving' | 'saved' | 'error'>('idle')
  const [autoSaveError, setAutoSaveError] = useState('')
  const [draftConflict, setDraftConflict] = useState(false)
  const [recoveryComparison, setRecoveryComparison] = useState<{ post: Post; variant: PostVariant } | null>(null)
  const compareTrigger = useRef<HTMLButtonElement>(null)
  const [checkingRecovery, setCheckingRecovery] = useState(false)
  const [switchingLanguage, setSwitchingLanguage] = useState(false)
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null)
  const [savedTimeAgo, setSavedTimeAgo] = useState<string>('')
  const [wordCount, setWordCount] = useState(0)
  const [readingMinutes, setReadingMinutes] = useState(1)
  const [showShortcutsModal, setShowShortcutsModal] = useState(false)
  const [showChecklistPopover, setShowChecklistPopover] = useState(false)
  const [showPublishReview, setShowPublishReview] = useState(false)
  const [editorMode, setEditorMode] = useState<'edit' | 'preview'>('edit')
  const [editorKey, setEditorKey] = useState(0)
  const [recoveredDraft, setRecoveredDraft] = useState(false)
  const contentPreview = usePostContentPreview(
    blogId,
    showSettingsSidebar || showSeoPreviewModal || showChecklistPopover,
    { title, description, contentHtml, languageCode: activeLang },
  )
  const activeSeoSuggestions = seoSuggestions?.languageCode === activeLang &&
    seoSuggestions.sourceTitle === title && seoSuggestions.sourceBody === contentHtml ? seoSuggestions : null
  const aiDraft = { title, description, contentHtml, languageCode: activeLang }
  const seoUnavailable = !aiStatus?.configured || aiStatus.editorialEnabled === false
  const seoProviderNote = aiStatus?.editorialEnabled === false ? 'AI editing is disabled for this blog.'
    : aiStatus?.configured ? `${aiStatus.provider} receives the title and article text for SEO suggestions.`
    : 'Configure an AI provider to generate SEO suggestions.'

  // Live Relative Time Elapsed Ticker (every 5 seconds)
  useEffect(() => {
    const updateAgo = () => {
      if (!lastSavedAt) {
        setSavedTimeAgo('')
        return
      }
      const diffSeconds = Math.floor((Date.now() - lastSavedAt.getTime()) / 1000)
      if (diffSeconds < 10) {
        setSavedTimeAgo('just now')
      } else if (diffSeconds < 60) {
        setSavedTimeAgo(`${diffSeconds}s ago`)
      } else if (diffSeconds < 3600) {
        const mins = Math.floor(diffSeconds / 60)
        setSavedTimeAgo(`${mins}m ago`)
      } else {
        setSavedTimeAgo(lastSavedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
      }
    }

    updateAgo()
    const interval = setInterval(updateAgo, 5000)
    return () => clearInterval(interval)
  }, [lastSavedAt])

  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null)
  const writer = useRef<WritingSession | null>(null)
  const writeQueue = useRef(Promise.resolve())
  const explicitSave = useRef(false)

  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const loadPostData = async () => {
    try {
      const [b, p] = await Promise.all([
        api.blogs.get(blogId),
        api.posts.get(blogId, postId),
      ])
      setBlog(b)
      setPost(p)
      setIsFeatured(p.isFeatured)
      setIsPage(p.isPage)
      setFeaturedImageUrl(p.featuredImageUrl || '')
      setCanonicalUrl(p.canonicalUrl || '')
      setSeries(seriesFormFromPost(p))

      // Check query params for active language or add language request
      // Select requested, default, or first variant
      const targetVariant =
        (requestedLang ? p.variants.find((v) => v.languageCode === requestedLang) : null) ||
        p.variants.find((v) => v.languageCode === b.defaultLanguage) ||
        p.variants[0]

      if (targetVariant) {
        selectVariant(targetVariant, p)
      }

      if (addLang && !p.variants.some((v) => v.languageCode === addLang)) {
        setShowAddLangModal(true)
      }

      api.ai.status(blogId).then(setAiStatus).catch(console.error)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const searchParams = useSearchParams()
  const requestedLang = searchParams.get('lang')
  const addLang = searchParams.get('addLang')

  useEffect(() => {
    loadPostData()
  }, [blogId, postId, requestedLang, addLang])

  useEffect(() => {
    let active = true
    api.tags.list(blogId).then(tags => {
      if (!active) return
      setTagCatalog(tags)
      for (const tag of tags) tagsById.current.set(tag.id, tag)
    }).catch(() => {
      if (active) setTagCatalog([])
    })
    return () => { active = false }
  }, [blogId])

  const selectVariant = (
    variant: PostVariant, sourcePost: Post | null = post, useRecovery = true, recovered?: RecoveryDraft,
  ) => {
    for (const tag of sourcePost?.tags ?? []) tagsById.current.set(tag.id, tag)
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current)
    }
    const savedDraft = variant.studioDraft
    const recoveryKey = postStudioDraftStorageKey(blogId, postId, variant.languageCode, userId)
    const version = studioVersion(variant)
    const recovery = recovered ?? (useRecovery ? readLocalDraft<RecoveryDraft>(recoveryKey) : null)
    const settingsBase = studioPostSettings(sourcePost)
    const savedSettings = savedDraft?.content.postSettings
    const recoverySettings = studioSettingsDelta(recovery?.settingsBase ?? settingsBase, recovery?.content.postSettings)
    const settingsVersion = (recoverySettings ? recovery?.settingsVersion : undefined) ??
      savedDraft?.content.postSettingsVersion ?? sourcePost?.updatedAt
    const serverContent: StudioDraftContent = {
      title: savedDraft?.content.title ?? variant.title,
      slug: savedDraft?.content.slug ?? workingSlug(variant),
      subtitle: studioSubtitle(savedDraft?.content, variant.subtitle),
      description: savedDraft?.content.description ?? variant.description ?? '',
      contentHtml: savedDraft?.content.contentHtml ?? variant.contentHtml ?? '',
      contentJson: savedDraft?.content.contentJson ?? variant.contentJson ?? '{}',
      postSettings: { ...settingsBase, ...savedSettings },
      scheduledAt: savedDraft?.content.scheduledAt ?? variant.scheduledAt ?? null,
      publishedAt: savedDraft?.content.publishedAt ?? variant.publishedAt ?? null,
    }
    const working = recovery ? {
      ...recovery.content,
      postSettings: { ...settingsBase, ...recoverySettings },
    } : serverContent
    const unversionedSettings = recovery
      ? !recovery.settingsBase && Boolean(recoverySettings)
      : !savedDraft?.content.postSettingsVersion && Boolean(studioSettingsDelta(settingsBase, savedSettings))
    const conflicted = Boolean((recovery && !sameStudioVersion(recovery.version, version) &&
      JSON.stringify(working) !== JSON.stringify(serverContent)) ||
      unversionedSettings ||
      (settingsVersion && sourcePost?.updatedAt && settingsVersion !== sourcePost.updatedAt &&
        studioSettingsDelta(settingsBase, working.postSettings)))
    writer.current = {
      language: variant.languageCode,
      version,
      storesEditsPrivately: Boolean(savedDraft) || variant.status !== 'DRAFT' ||
        Boolean(sourcePost?.variants.some(item => item.languageCode !== variant.languageCode && item.status !== 'DRAFT')),
      recoveryKey,
      saved: recoverySettings && settingsVersion !== savedDraft?.content.postSettingsVersion ? '' : JSON.stringify(serverContent),
      latest: JSON.stringify(working),
      settingsBase,
      settingsVersion,
      conflicted,
    }
    setActiveLang(variant.languageCode)
    setTitle(working.title)
    setSlug(working.slug)
    setSubtitle(working.subtitle ?? '')
    setDescription(working.description)
    setContentHtml(working.contentHtml)
    setContentJson(working.contentJson)
    setStatus(variant.status)
    setScheduledAt(working.scheduledAt ?? null)
    setPublishedAt(working.publishedAt ?? null)
    setIsFeatured(working.postSettings?.isFeatured ?? false)
    setIsPage(working.postSettings?.isPage ?? false)
    setFeaturedImageUrl(working.postSettings?.featuredImageUrl ?? '')
    setCanonicalUrl(working.postSettings?.canonicalUrl ?? '')
    setSeries(seriesFormFromPost(working.postSettings))
    setDraftTagIds(working.postSettings?.tagIds)
    setAutoSaveStatus(conflicted ? 'error' : recovery ? 'unsaved' : savedDraft ? 'saved' : 'idle')
    setAutoSaveError('')
    setDraftConflict(conflicted)
    setLastSavedAt(savedDraft ? new Date(savedDraft.savedAt) : null)
    setRecoveredDraft(Boolean(recovery))
    setEditorKey(value => value + 1)
    setEditorMode('edit')
  }

  const draftContent: StudioDraftContent = {
    title, slug, subtitle, description, contentHtml, contentJson,
    postSettings: {
      isFeatured, isPage, featuredImageUrl, canonicalUrl: canonicalUrl.trim(),
      seriesSlug: series.slug.trim(), seriesTitle: series.title.trim(), seriesOrder: parseSeriesOrder(series.order) ?? null,
      tagIds: draftTagIds,
    },
    scheduledAt, publishedAt,
  }
  const draftSignature = JSON.stringify(draftContent)

  useEffect(() => {
    const current = writer.current
    if (loading || !current || current.language !== activeLang) return
    current.latest = draftSignature
    if (!current.conflicted && current.saved === draftSignature) {
      const recovery = readLocalDraft<RecoveryDraft>(current.recoveryKey)
      if (recovery && JSON.stringify(recovery.content) === draftSignature) writeLocalDraft(current.recoveryKey, null)
      return
    }
    const previous = readLocalDraft<RecoveryDraft>(current.recoveryKey)
    writeLocalDraft(current.recoveryKey, {
      content: draftContent,
      version: current.conflicted ? previous?.version ?? current.version : current.version,
      settingsBase: current.conflicted && previous ? previous.settingsBase : current.settingsBase,
      settingsVersion: current.settingsVersion,
    } satisfies RecoveryDraft)
    if (explicitSave.current || current.conflicted) return
    setAutoSaveStatus('unsaved')
    const timer = setTimeout(() => {
      void persistDraft(current, draftContent, draftSignature)
    }, 2500)
    autoSaveTimerRef.current = timer
    return () => clearTimeout(timer)
  }, [activeLang, draftSignature, editorKey, loading, saving])

  // Keyboard Shortcuts: Cmd+S / Ctrl+S to save draft, ? to show cheat sheet
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && !e.shiftKey) {
        e.preventDefault()
        if (!showPublishReview) void saveWorkingDraft()
      }

      if (e.key === '?' && !e.metaKey && !e.ctrlKey) {
        const target = e.target as HTMLElement
        const isInputField =
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          Boolean(target.closest('.ProseMirror'))
        if (!isInputField) {
          e.preventDefault()
          setShowShortcutsModal((prev) => !prev)
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [blogId, postId, activeLang, draftSignature, showPublishReview])

  useEffect(() => {
    if (!showRevisionsModal) return
    let active = true
    setRevisionsLanguage(activeLang)
    setLoadingRevisions(true)
    setRevisionError('')
    setRevisions([])
    setSelectedRevision(null)
    api.revisions.list(blogId, postId, activeLang).then(list => {
      if (!active) return
      setRevisions(list)
      setSelectedRevision(list[0] ?? null)
    }).catch(failure => {
      if (active) setRevisionError(failure instanceof Error ? failure.message : 'Could not load snapshots.')
    }).finally(() => {
      if (active) setLoadingRevisions(false)
    })
    return () => { active = false }
  }, [showRevisionsModal, blogId, postId, activeLang, revisionAttempt])

  const handleRestoreRevision = async () => {
    const current = writer.current
    if (!selectedRevision || !current || current.language !== revisionsLanguage || loadingRevisions ||
      revisionError || explicitSave.current || switchingLanguage || restoringRevision) return
    if (!confirm(`Restore revision from ${new Date(selectedRevision.createdAt).toLocaleString()} into your draft? The published story will not change.`)) {
      return
    }

    setRestoringRevision(true)
    setError('')
    try {
      if (!await flushWritingSession(current)) return
      const restored = await api.revisions.restore(blogId, postId, current.language, selectedRevision.id, current.version)
      if (writer.current !== current) return
      if (current.latest !== current.saved) {
        current.conflicted = true
        setDraftConflict(true)
        setShowRevisionsModal(false)
        return
      }
      writeLocalDraft(current.recoveryKey, null)
      setPost(value => value && {
        ...value,
        variants: value.variants.map(variant => variant.languageCode === current.language ? restored : variant),
      })
      selectVariant(restored, post, false)
      setShowRevisionsModal(false)
      setMessage('Revision restored into your draft.')
    } catch (err: any) {
      setError(err.message || 'Failed to restore revision')
      if (err instanceof ApiError && err.status === 409) {
        current.conflicted = true
        setDraftConflict(true)
        setShowRevisionsModal(false)
      }
    } finally {
      setRestoringRevision(false)
    }
  }

  const handleExportMarkdown = () => {
    const postTags = post?.tags?.map((t) => `"${t.name}"`).join(', ') || ''
    const frontmatter = [
      '---',
      `title: "${(title || '').replace(/"/g, '\\"')}"`,
      `slug: "${slug || ''}"`,
      `language: "${activeLang}"`,
      `status: "${status}"`,
      `published_at: ${publishedAt ? `"${publishedAt}"` : 'null'}`,
      subtitle ? `subtitle: "${subtitle.replace(/"/g, '\\"')}"` : null,
      description ? `description: "${description.replace(/"/g, '\\"')}"` : null,
      featuredImageUrl ? `featured_image: "${featuredImageUrl}"` : null,
      `tags: [${postTags}]`,
      '---',
      '',
      contentHtml || '',
    ]
      .filter((line) => line !== null)
      .join('\n')

    const blob = new Blob([frontmatter], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${slug || 'article'}.md`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const persistDraft = (
    current: WritingSession,
    content: StudioDraftContent,
    signature: string,
    transition?: PostStatus,
  ) => queueDraftWrite(writeQueue, async () => {
    if (current.conflicted) return false
    if (!transition && (signature !== current.latest || signature === current.saved)) return true
    if (writer.current === current) setAutoSaveStatus('saving')
    const postSettings = studioSettingsForSave(
      current.settingsBase,
      content.postSettings,
      transition === 'DRAFT' && status === 'SCHEDULED',
    )
    const payload = { ...content, postSettings, postSettingsVersion: postSettings ? current.settingsVersion : undefined }
    try {
      if (current.storesEditsPrivately && !transition) {
        const draft = await api.posts.saveStudioDraft(blogId, postId, current.language, current.version, payload)
        current.version = { ...current.version, draftRevision: draft.revision }
        setPost(value => value && {
          ...value,
          variants: value.variants.map(item => item.languageCode === current.language ? { ...item, studioDraft: draft } : item),
        })
      } else {
        const variant = await api.posts.updateVariant(blogId, postId, current.language, {
          ...payload,
          status: transition ?? 'DRAFT',
          studioVersion: current.version,
          studioAutosave: !transition,
        })
        current.version = studioVersion(variant)
        const appliedSettings = variant.studioDraft ? undefined : postSettings
        if (appliedSettings) {
          current.settingsBase = { ...current.settingsBase, ...appliedSettings }
          current.settingsVersion = variant.postSettingsVersion ?? current.settingsVersion
        }
        current.storesEditsPrivately = Boolean(variant.studioDraft) || variant.status !== 'DRAFT' ||
          Boolean(post?.variants.some(item => item.languageCode !== current.language && item.status !== 'DRAFT'))
        setPost(value => value && {
          ...value,
          updatedAt: variant.postSettingsVersion ?? value.updatedAt,
          isFeatured: appliedSettings?.isFeatured ?? value.isFeatured,
          isPage: appliedSettings?.isPage ?? value.isPage,
          featuredImageUrl: appliedSettings?.featuredImageUrl === undefined ? value.featuredImageUrl : appliedSettings.featuredImageUrl || null,
          canonicalUrl: appliedSettings?.canonicalUrl === undefined ? value.canonicalUrl : appliedSettings.canonicalUrl || null,
          seriesSlug: appliedSettings?.seriesSlug === undefined ? value.seriesSlug : appliedSettings.seriesSlug || null,
          seriesTitle: appliedSettings?.seriesTitle === undefined ? value.seriesTitle : appliedSettings.seriesTitle || null,
          seriesOrder: appliedSettings?.seriesOrder === undefined ? value.seriesOrder : appliedSettings.seriesOrder,
          tags: appliedSettings?.tagIds?.map(id => tagsById.current.get(id))
            .filter((tag): tag is Tag => Boolean(tag)) ?? value.tags,
          variants: value.variants.map(item => item.languageCode === current.language ? variant : item),
        })
        if (transition && writer.current === current) {
          const savedSlug = variant.studioDraft?.content.slug ?? workingSlug(variant)
          setStatus(variant.status)
          setScheduledAt(variant.scheduledAt)
          setPublishedAt(variant.publishedAt)
          setSlug(savedSlug)
          content = { ...content, slug: savedSlug, scheduledAt: variant.scheduledAt, publishedAt: variant.publishedAt }
        }
      }
      current.saved = JSON.stringify(content)
      const recovery = readLocalDraft<RecoveryDraft>(current.recoveryKey)
      if (current.latest === signature) {
        current.latest = current.saved
        if (recovery && JSON.stringify(recovery.content) === signature) writeLocalDraft(current.recoveryKey, null)
      } else if (recovery && JSON.stringify(recovery.content) === current.latest) {
        writeLocalDraft(current.recoveryKey, {
          ...recovery, version: current.version, settingsBase: current.settingsBase, settingsVersion: current.settingsVersion,
        })
      }
      if (writer.current === current) {
        setRecoveredDraft(false)
        setAutoSaveError('')
        setLastSavedAt(new Date())
        setAutoSaveStatus(current.latest === current.saved ? 'saved' : 'unsaved')
      }
      return true
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) current.conflicted = true
      if (writer.current === current) {
        setAutoSaveStatus('error')
        if (current.conflicted) {
          setDraftConflict(true)
          setShowPublishReview(false)
        }
        const message = failure instanceof Error ? failure.message : 'Failed to save this draft.'
        if (transition) setError(message)
        else setAutoSaveError(message)
      }
      return false
    }
  })

  const flushWritingSession = async (current: WritingSession) => {
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current)
    current.latest = draftSignature
    const saved = await persistDraft(current, draftContent, draftSignature)
    return saved && current.latest === current.saved
  }

  const switchLanguage = async (language: string) => {
    const current = writer.current
    if (!current || language === current.language || switchingLanguage || explicitSave.current) return
    setSwitchingLanguage(true)
    setError('')
    try {
      if (!await flushWritingSession(current)) return
      const refreshed = await api.posts.get(blogId, postId)
      const target = refreshed.variants.find(variant => variant.languageCode === language)
      if (writer.current !== current || current.latest !== current.saved || !target) return
      setPost(refreshed)
      selectVariant(target, refreshed)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not switch languages.')
    } finally {
      setSwitchingLanguage(false)
    }
  }

  const openRecovery = async () => {
    const current = writer.current
    if (!current) return
    setCheckingRecovery(true)
    setError('')
    try {
      const fresh = await api.posts.get(blogId, postId)
      const variant = fresh.variants.find(item => item.languageCode === current.language)
      if (writer.current === current && variant) setRecoveryComparison({ post: fresh, variant })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not load the saved version.')
    } finally {
      setCheckingRecovery(false)
    }
  }

  const resolveRecovery = (keepMine: boolean) => {
    const current = writer.current
    if (!current || !recoveryComparison) return
    const { post: fresh, variant } = recoveryComparison
    let recovered: RecoveryDraft | undefined
    const base = studioPostSettings(fresh)
    if (keepMine) {
      const edits = studioSettingsDelta(current.settingsBase, draftContent.postSettings)
      recovered = {
        version: studioVersion(variant),
        content: {
          ...draftContent,
          postSettings: { ...base, ...edits },
          scheduledAt: draftContent.scheduledAt,
          publishedAt: draftContent.publishedAt,
        },
        settingsBase: base,
        settingsVersion: fresh.updatedAt,
      }
    } else if (variant.studioDraft?.content.postSettings &&
      variant.studioDraft.content.postSettingsVersion !== fresh.updatedAt) {
      recovered = {
        version: studioVersion(variant),
        content: { ...variant.studioDraft.content, postSettings: base },
        settingsBase: base,
        settingsVersion: fresh.updatedAt,
      }
    }
    writeLocalDraft(current.recoveryKey, recovered ?? null)
    setRecoveryComparison(null)
    setPost(fresh)
    setError('')
    selectVariant(variant, fresh, false, recovered)
  }

  const saveWorkingDraft = async (transition?: PostStatus, nextScheduledAt?: string) => {
    const current = writer.current
    if (!current || current.conflicted || explicitSave.current || switchingLanguage || restoringRevision) return
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current)
    explicitSave.current = true
    setSaving(true)
    setError('')
    setMessage('')
    const content = transition ? {
      ...draftContent,
      slug: transition === 'DRAFT' ? slug : slug.trim() || suggestedStorySlug(title, postId, activeLang),
      scheduledAt: transition === 'SCHEDULED' ? nextScheduledAt ?? scheduledAt : null,
    } : draftContent
    try {
      if (await persistDraft(current, content, draftSignature, transition) && writer.current === current) {
        setShowPublishReview(false)
        setMessage(transition === 'PUBLISHED' ? 'Story published.' : transition === 'SCHEDULED'
          ? 'Story scheduled.' : current.storesEditsPrivately ? 'Saved privately.' : 'Draft saved.')
      }
    } finally {
      explicitSave.current = false
      setSaving(false)
    }
  }

  const handleAddLanguageVariant = async () => {
    const lang = newLangCode.trim().toLowerCase()
    if (!lang) return

    if (!isLanguageSupported(lang)) {
      alert(`Language '${lang}' is not supported. Supported: ${SUPPORTED_LANGUAGES.map((l) => l.code).join(', ')}`)
      return
    }

    if (post?.variants.some((v) => v.languageCode === lang)) {
      alert(`Variant for '${lang.toUpperCase()}' already exists.`)
      return
    }

    try {
      const current = writer.current
      if (current && !await flushWritingSession(current)) return
      const variant = await api.posts.createVariant(blogId, postId, lang, {
        title: `${title} (${lang.toUpperCase()})`, slug: slug ? `${slug}-${lang}` : `draft-${postId}-${lang}`,
        description, contentHtml, contentJson, status: 'DRAFT',
      })
      const refreshed = await api.posts.get(blogId, postId)
      setPost(refreshed)
      selectVariant(variant, refreshed)
      setShowAddLangModal(false)
      setNewLangCode('')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not add language.')
    }
  }

  const handleAiTranslate = async () => {
    const target = targetAiLang.trim().toLowerCase()
    const current = writer.current
    if (!target || !current || translating || explicitSave.current) return
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current)
    setTranslationError('')
    setTranslationPreview(null)
    setTranslationSource(null)
    setTranslating(true)
    try {
      const saved = await persistDraft(current, draftContent, draftSignature)
      if (!saved || writer.current !== current || current.latest !== current.saved) {
        throw new Error('Save the latest source draft before translating.')
      }
      const preview = await api.ai.translate(blogId, postId, {
        sourceLanguage: activeLang,
        targetLanguage: target,
        sourceVersion: current.version,
      })
      if (writer.current === current) {
        setTranslationSource({
          languageCode: current.language,
          title: draftContent.title,
          subtitle: draftContent.subtitle ?? '',
          slug: draftContent.slug,
          description: draftContent.description,
          contentHtml: draftContent.contentHtml,
        })
        setTranslationPreview(preview)
      }
    } catch (failure) {
      setTranslationError(failure instanceof Error ? failure.message : 'Could not generate a translation.')
    } finally {
      setTranslating(false)
    }
  }

  const handleSaveTranslation = async () => {
    const current = writer.current
    if (!translationPreview || !current || translating) return
    if (current.latest !== current.saved || current.language !== translationPreview.sourceLanguage) {
      setTranslationError('The source has unsaved changes. Close this preview and generate again.')
      return
    }
    setTranslationError('')
    setTranslating(true)
    try {
      const translatedVariant = await api.ai.saveTranslation(blogId, postId, translationPreview)
      const updatedPost = post && { ...post, variants: [...post.variants.filter(item => item.id !== translatedVariant.id), translatedVariant] }
      setPost(updatedPost)
      if (writer.current === current) selectVariant(translatedVariant, updatedPost)
      setTranslationPreview(null)
      setTranslationSource(null)
      setShowAiTranslateModal(false)
      setTargetAiLang('')
      setMessage(`${getLanguageOption(translatedVariant.languageCode).label} translation saved as a draft.`)
    } catch (failure) {
      setTranslationError(failure instanceof Error ? failure.message : 'Could not save the translation.')
    } finally {
      setTranslating(false)
    }
  }

  const handleGenerateSeo = async () => {
    if (seoUnavailable) return
    setError('')
    setMessage('')
    setGeneratingSeo(true)

    try {
      const seo = await api.ai.generateSeo(blogId, postId, {
        languageCode: activeLang, title, contentHtml,
      })

      setSeoSuggestions({ ...seo, languageCode: activeLang, sourceTitle: title, sourceBody: contentHtml })
      setMessage('AI generated suggestions. Choose which ones to apply.')
    } catch (err: any) {
      setError(err.message || 'AI SEO generation failed. Please verify AI_API_KEY.')
    } finally {
      setGeneratingSeo(false)
    }
  }

  const handleSendNewsletter = async () => {
    setSendingNewsletter(true)
    setError('')
    setMessage('')
    try {
      const res = await api.newsletters.sendForPost(blogId, postId, {
        subject: newsletterSubject.trim() || undefined,
      })
      setShowNewsletterModal(false)
      setMessage(res.message)
    } catch (err: any) {
      setError(err.message || 'Failed to dispatch newsletter')
    } finally {
      setSendingNewsletter(false)
    }
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const res = await api.media.upload(blogId, file)
      setFeaturedImageUrl(res.url)
      setMessage('Image uploaded successfully!')
    } catch (err: any) {
      setError(err.message || 'Image upload failed')
    }
  }

  const getPublicUrl = (publicSlug: string) => {
    if (!blog || typeof window === 'undefined') return '#'
    return `${publicBlogUrl(blog, window.location)}/${publicSlug}`
  }

  const handleDeletePost = async () => {
    if (!confirm('Are you sure you want to permanently delete this post and all its translations?')) return

    try {
      await api.posts.delete(blogId, postId)
      router.push(`/blogs/${blogId}/posts`)
    } catch (err: any) {
      alert(err.message || 'Failed to delete post')
    }
  }

  if (loading || !post || !blog) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Spinner size="md" aria-label="Loading editor studio" />
      </div>
    )
  }

  const isAuthor = blog.memberRole === 'AUTHOR'
  const canPublish = !isAuthor
  const hasPublicVariant = post.variants.some(variant => variant.status !== 'DRAFT')
  const canEditPost = !isAuthor || (post.createdByUserId === userId && !hasPublicVariant)
  if (!canEditPost) {
    const reason = post.createdByUserId == null
      ? 'This older draft has no recorded author. Ask a blog editor to take ownership before editing.'
      : hasPublicVariant
        ? 'This story has been published or scheduled. Ask a blog editor to make changes.'
        : 'This draft belongs to another author. Ask a blog editor to review it.'
    return (
      <main className="mx-auto w-full max-w-5xl space-y-4 px-4 py-6 sm:px-8">
        <Banner status="warning" title={reason} container="section" />
        <Button label="Back to Posts" href={`/blogs/${blogId}/posts`} as={Link} variant="secondary" />
      </main>
    )
  }

  const suggestedSlug = suggestedStorySlug(title, postId, activeLang)
  const requiresScheduleReview =
    post?.variants.find(variant => variant.languageCode === activeLang)?.requiresScheduleReview === true
  const livePostUrl = getPublicUrl(post.variants.find(variant => variant.languageCode === activeLang)?.slug ?? slug)
  const counterpartVariant = post.variants.find((v) => v.languageCode !== activeLang)
  const publishTagNames = (draftTagIds ?? post.tags.map(tag => tag.id))
    .map(id => tagsById.current.get(id)?.name)
    .filter((name): name is string => Boolean(name))

  return (
    <div className={`mx-auto w-full space-y-6 px-4 py-6 sm:px-8 ${isSplitMode ? 'max-w-7xl' : 'max-w-5xl'}`}>
      <header className="relative flex flex-wrap items-center justify-between gap-3 border-b border-console-line pb-3">
        <div className="flex items-center gap-3 min-w-0">
          <IconButton
            label="Back to Posts"
            href={`/blogs/${blogId}/posts`}
            as={Link}
            variant="secondary"
            size="sm"
            icon={<ChevronLeft className="h-4 w-4" />}
          />
          <div className="flex items-center gap-2 flex-wrap">
            <Badge
              label={`${activeLang.toUpperCase()} · ${status[0]}${status.slice(1).toLowerCase()}`}
              variant={status === 'PUBLISHED' ? 'success' : status === 'SCHEDULED' ? 'info' : 'neutral'}
            />

            {/* Live Auto-Save Status Pill */}
            <span role="status" title={lastSavedAt ? `Saved at ${lastSavedAt.toLocaleTimeString()}` : undefined}>
              <Badge
                label={
                  autoSaveStatus === 'saving' ? 'Saving…' :
                  autoSaveStatus === 'saved' ? `${writer.current?.storesEditsPrivately ? 'Saved privately' : 'Saved'} · ${savedTimeAgo || 'just now'}` :
                  autoSaveStatus === 'unsaved' ? 'Unsaved changes' :
                  autoSaveStatus === 'error' ? 'Couldn’t save' : 'No unsaved changes'
                }
                variant={
                  autoSaveStatus === 'saved' ? 'success' :
                  autoSaveStatus === 'unsaved' ? 'warning' :
                  autoSaveStatus === 'error' ? 'error' :
                  autoSaveStatus === 'saving' ? 'info' : 'neutral'
                }
              />
            </span>

            {/* Metrics Telemetry */}
            <span className="hidden items-center text-sm tabular-nums text-console-muted md:inline-flex">
              {writingMetricsLabel(activeLang, {
                words: wordCount,
                minutes: readingMinutes,
                characters: thaiBodyCharacterCount(contentHtml),
              })}
            </span>

            {status === 'SCHEDULED' && scheduledAt && (
              <span className="text-sm tabular-nums text-console-muted">
                Due: {new Date(scheduledAt).toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>
        </div>

        {/* Action Controls - Right Aligned */}
        <div className="flex flex-wrap items-center gap-2">
          <Button label={editorMode === 'edit' ? 'Preview' : 'Back to editing'} variant="ghost" size="sm"
            onClick={() => setEditorMode(editorMode === 'edit' ? 'preview' : 'edit')} />
          <Button label="Save Draft" onClick={() => void saveWorkingDraft()} variant="secondary" size="sm"
            isDisabled={saving || switchingLanguage || draftConflict} icon={<Save className="h-3.5 w-3.5" />} />
          <Button
            label={status === 'PUBLISHED' ? 'Update Published' : 'Publish'}
            onClick={() => { setError(''); setShowPublishReview(true) }}
            variant="primary"
            size="sm"
            isDisabled={!canPublish || saving || switchingLanguage || draftConflict}
            icon={<Send className="h-3.5 w-3.5" />}
          />
          {!canPublish && <span role="status" className="text-sm text-console-muted">An editor must publish this story.</span>}
          <details className="sm:relative" onKeyDown={event => {
            if (event.key === 'Escape') {
              event.stopPropagation()
              event.currentTarget.open = false
              event.currentTarget.querySelector('summary')?.focus()
            }
          }} onClick={event => {
            if ((event.target as Element).closest('button, a')) event.currentTarget.open = false
          }}>
            <summary ref={toolsSummaryRef} className="cursor-pointer rounded-inner px-2 py-1 text-sm text-console-muted">Tools</summary>
            <div className="absolute inset-x-0 z-40 mt-2 flex flex-col items-stretch gap-1 rounded-element border border-console-line bg-console-panel p-2 shadow-astryx-mid sm:left-auto sm:w-60">
          {status === 'PUBLISHED' && (
            <Button
              label="Live Post"
              href={livePostUrl}
              target="_blank"
              rel="noopener noreferrer"
              variant="secondary"
              size="sm"
              icon={<Globe className="h-3.5 w-3.5" />}
              endContent={<ExternalLink className="h-3 w-3" />}
            />
          )}

          <Button
            label="AI Translate"
            onClick={() => setShowAiTranslateModal(true)}
            variant="secondary"
            size="sm"
            icon={<Sparkles className="h-3.5 w-3.5" />}
            tooltip="Auto-translate to another language with AI"
          />

          <Button
            label="History"
            onClick={() => {
              setLoadingRevisions(true)
              setShowRevisionsModal(true)
            }}
            variant="secondary"
            size="sm"
            icon={<History className="h-3.5 w-3.5" />}
            tooltip="Version history and snapshot rollbacks"
          />

          <Button
            label="Export .md"
            onClick={handleExportMarkdown}
            variant="secondary"
            size="sm"
            icon={<FileDown className="h-3.5 w-3.5" />}
            tooltip="Export this post as Markdown (.md) with YAML frontmatter"
          />

          <Button
            label="SEO & Social"
            onClick={() => setShowSeoPreviewModal(true)}
            variant="secondary"
            size="sm"
            icon={<Globe className="h-3.5 w-3.5" />}
            tooltip="Preview Google search snippet and social share cards"
          />

          <IconButton
            label="Toggle Post Settings"
            onClick={() => setShowSettingsSidebar(!showSettingsSidebar)}
            variant={showSettingsSidebar ? 'primary' : 'secondary'}
            size="sm"
            icon={<SettingsIcon className="h-3.5 w-3.5" />}
          />

          {/* Keyboard Shortcuts Button */}
          <IconButton
            label="Keyboard shortcuts (?)"
            onClick={() => setShowShortcutsModal(true)}
            variant="secondary"
            size="sm"
            icon={<Command className="h-3.5 w-3.5" />}
          />

          {status === 'SCHEDULED' && (
            <Button
              label="Revert to Draft"
              onClick={() => void saveWorkingDraft('DRAFT')}
              variant="secondary"
              size="sm"
              isLoading={saving}
              isDisabled={saving}
              icon={saving ? undefined : <RotateCcw className="h-3.5 w-3.5" />}
              tooltip="Cancel schedule and revert back to draft"
            />
          )}

          {status !== 'PUBLISHED' && <Button
            label={status === 'SCHEDULED' ? 'Reschedule' : 'Schedule'}
            onClick={() => { setError(''); setShowPublishReview(true) }}
            variant="secondary"
            size="sm"
            isDisabled={saving || !canPublish || switchingLanguage || draftConflict}
            icon={<Clock className="h-3.5 w-3.5" />}
          />}

          <Button
            label="Publish checklist"
            onClick={() => setShowChecklistPopover(!showChecklistPopover)}
            variant="secondary"
            size="sm"
            icon={<CheckSquare className="size-4" strokeWidth={1.5} />}
            aria-expanded={showChecklistPopover}
            aria-controls="publish-checklist"
          />

          {status === 'PUBLISHED' && (
            <Button
              label="Newsletter"
              onClick={() => {
                setNewsletterSubject(title)
                setShowNewsletterModal(true)
              }}
              variant="secondary"
              size="sm"
              icon={<Mail className="h-3.5 w-3.5" />}
              tooltip="Send newsletter campaign to subscribers"
            />
          )}
            </div>
          </details>
        </div>
      </header>

      <section id="publish-checklist" hidden={!showChecklistPopover} aria-labelledby={showChecklistPopover ? 'publish-checklist-title' : undefined}>
        {showChecklistPopover && (
          <PublishChecklistPopover
            title={title}
            slug={slug || suggestedSlug}
            wordCount={wordCount}
            description={description}
            preview={contentPreview}
            featuredImageUrl={featuredImageUrl}
            languageCode={activeLang}
            counterpartTitle={counterpartVariant?.title}
            counterpartLanguageCode={counterpartVariant?.languageCode}
            bodyHtml={contentHtml}
            seriesOrder={parseSeriesOrder(series.order)}
            onOpenSettings={() => {
              setShowChecklistPopover(false)
              setShowSettingsSidebar(true)
            }}
          />
        )}
      </section>

      {/* Notifications */}
      {error && (
        <Banner status="error" title={error} container="section" />
      )}
      {autoSaveError && <Banner status="error" title={autoSaveError} container="section" />}
      {draftConflict && (
        <Banner status="warning" title="Your edits are still in this browser. Review the saved version to continue." container="section"
          endContent={<Button ref={compareTrigger} label="Compare versions" size="sm" variant="secondary" isLoading={checkingRecovery}
            onClick={() => void openRecovery()} />} />
      )}
      {requiresScheduleReview && (
        <Banner
          status="warning"
          title="This schedule needs review before it can publish. Review its settings and reschedule it to continue."
          container="section"
        />
      )}
      {message && (
        <Banner status="success" title={message} container="section" />
      )}
      {recoveredDraft && <Banner status="info" title="Restored unsaved edits from this browser." container="section" />}

      {/* Language / Variant Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          label="Post language"
          value={activeLang}
          isDisabled={switchingLanguage || saving || restoringRevision || draftConflict}
          onChange={languageCode => void switchLanguage(languageCode)}
          size="sm"
        >
          {post.variants.map((variant) => (
              <SegmentedControlItem
                key={variant.languageCode}
                value={variant.languageCode}
                label={getLanguageOption(variant.languageCode).label}
              />
          ))}
        </SegmentedControl>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {post.variants.length > 1 && counterpartVariant && (
            <Button
              label={isSplitMode ? 'Exit Split View' : 'Split Translation View'}
              onClick={() => setIsSplitMode(!isSplitMode)}
              variant={isSplitMode ? 'primary' : 'secondary'}
              size="sm"
              icon={<Columns className="h-3.5 w-3.5" />}
              tooltip="Toggle Split-Screen Translation Workbench"
            />
          )}

          {/* Action button if any supported language is missing */}
          {SUPPORTED_LANGUAGES.some((l) => !post.variants.some((v) => v.languageCode === l.code)) && (
            <Button
              label="Add Counterpart Draft"
              onClick={() => {
                const missing = SUPPORTED_LANGUAGES.find((l) => !post.variants.some((v) => v.languageCode === l.code))
                if (missing) {
                  setNewLangCode(missing.code)
                  setTargetAiLang(missing.code)
                }
                setShowAddLangModal(true)
              }}
              variant="secondary"
              size="sm"
              icon={<Plus className="h-3 w-3" />}
            />
          )}
        </div>
      </div>

      {/* Main Studio Area - Full Page Width with Perfectly Aligned Box Edges */}
      <div className="flex flex-col lg:flex-row items-start gap-6 w-full">
        {/* Split Workbench: Read-Only Reference Panel on the Left */}
        {isSplitMode && counterpartVariant && (
          <Card padding={0} className="flex-1 min-w-0 w-full overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-console-line bg-console-paper px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-console-ink">
                  {getLanguageOption(counterpartVariant.languageCode).label} reference
                </span>
                <Badge label={counterpartVariant.status} variant={counterpartVariant.status === 'PUBLISHED' ? 'success' : 'neutral'} />
              </div>
              <Button
                label={copiedSource ? 'Copied' : 'Copy Text'}
                onClick={() => {
                  navigator.clipboard.writeText(
                    `${counterpartVariant.title}\n\n${counterpartVariant.description || ''}\n\n${counterpartVariant.contentHtml.replace(/<[^>]*>/g, '')}`
                  )
                  setCopiedSource(true)
                  setTimeout(() => setCopiedSource(false), 2000)
                }}
                variant="secondary"
                size="sm"
                icon={copiedSource ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                tooltip="Copy reference text to clipboard"
              />
            </div>

            <div className="p-6 border-b border-zinc-100 bg-zinc-50/20">
              <h2 lang={counterpartVariant.languageCode} className="text-xl font-semibold leading-snug text-console-ink lg:text-2xl">
                {counterpartVariant.title}
              </h2>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-console-line pt-3 text-sm text-console-muted">
                <span>/{counterpartVariant.slug}</span>
                <span>&bull;</span>
                <span>
                  {isThaiLanguage(counterpartVariant.languageCode)
                    ? `${thaiBodyCharacterCount(counterpartVariant.contentHtml)} characters · reading time n/a`
                    : `${counterpartVariant.wordCount} words`}
                </span>
              </div>
              {counterpartVariant.description && (
                <p className="mt-3 text-xs text-zinc-600 bg-zinc-50 p-3 rounded-element border border-zinc-200/70 leading-relaxed">
                  {counterpartVariant.description}
                </p>
              )}
            </div>

            <div className="p-6 max-h-[calc(100vh-280px)] overflow-y-auto prose prose-zinc prose-sm bg-white">
              <div lang={counterpartVariant.languageCode}
                dangerouslySetInnerHTML={{
                  __html:
                    counterpartVariant.contentHtml ||
                    '<p class="text-zinc-400 italic">No content in reference variant.</p>',
                }}
              />
            </div>
          </Card>
        )}

        {/* Unified Editor Card - Left/Right Side */}
        <section className="flex-1 min-w-0 w-full">
          {isSplitMode && (
            <div className="px-5 py-3 bg-zinc-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-base">{getLanguageOption(activeLang).flag}</span>
                <span className="text-xs font-bold uppercase tracking-tight">
                  Editing: {getLanguageOption(activeLang).nativeName} ({activeLang.toUpperCase()})
                </span>
                <Badge label={status} variant={status === 'PUBLISHED' ? 'success' : status === 'SCHEDULED' ? 'info' : 'neutral'} />
              </div>
              <span className="text-[11px] font-mono text-zinc-400">
                {autoSaveStatus === 'saved' ? 'Saved' : autoSaveStatus === 'saving' ? 'Saving...' : ''}
              </span>
            </div>
          )}
          <div className="editor-writing-title mb-4">
            <StoryTitle title={title} subtitle={subtitle} languageCode={activeLang}
              preview={editorMode === 'preview'} onChange={setTitle} onSubtitleChange={setSubtitle} />
          </div>

          {/* TipTap Rich Editor embedded inside the aligned container */}
          <TipTapEditor
            key={`${activeLang}-${editorKey}`}
            content={contentHtml}
            embedded={true}
            writingLayout
            mode={editorMode}
            onModeChange={setEditorMode}
            onUseImageAsCover={url => { setFeaturedImageUrl(url); setMessage('Cover image selected for this draft.') }}
            featuredImageUrl={featuredImageUrl}
            previewTitle={title}
            previewSubtitle={subtitle}
            previewSlug={slug || suggestedSlug}
            previewPostId={postId}
            previewIsFeatured={isFeatured}
            previewIsPage={isPage}
            previewCanonicalUrl={canonicalUrl}
            previewPublishedAt={publishedAt}
            previewTagIds={draftTagIds ?? post?.tags.map(tag => tag.id)}
            previewDescription={description}
            blogId={blogId}
            languageCode={activeLang}
            publicPostUrl={getPublicUrl(slug || suggestedSlug)}
            onWordCountChange={(words, minutes) => {
              setWordCount(words)
              setReadingMinutes(minutes)
            }}
            onChange={(html, json) => {
              setContentHtml(html)
              setContentJson(json)
            }}
          />
        </section>

        {/* Post Settings Drawer - Right Side (Aligns Side-to-Side Flush) */}
      <PostSettingsDrawer
          isOpen={showSettingsSidebar}
          onClose={() => setShowSettingsSidebar(false)}
          featuredImageUrl={featuredImageUrl}
          setFeaturedImageUrl={setFeaturedImageUrl}
          fileInputRef={fileInputRef}
          handleImageUpload={handleImageUpload}
          activeLang={activeLang}
          title={title}
          slug={slug}
          bodyHtml={contentHtml}
          tagCount={draftTagIds?.length ?? post.tags.length}
          seriesOrder={parseSeriesOrder(series.order)}
          counterpartTitle={counterpartVariant?.title}
          description={description}
          excerptPreview={contentPreview}
          seriesFields={{ blogId, postId, value: series, onChange: setSeries }}
          setDescription={setDescription}
          editorialTools={<>
            <AiTagPicker key={`${postId}:${activeLang}`} blogId={blogId} postId={postId}
              draft={aiDraft} selected={draftTagIds ?? post.tags.map(tag => tag.id)} onApply={(ids, tags) => {
                for (const tag of tags) tagsById.current.set(tag.id, tag)
                setDraftTagIds(ids)
              }} provider={aiStatus} canManageTags={!isAuthor} />
            <WritingStylePanel key={`${blogId}:${activeLang}`} blogId={blogId} draft={aiDraft} provider={aiStatus} />
          </>}
          handleGenerateSeo={handleGenerateSeo}
          generatingSeo={generatingSeo}
          seoProviderNote={seoProviderNote}
          seoUnavailable={seoUnavailable}
          seoSuggestions={activeSeoSuggestions}
          onDismissSeoSuggestions={() => setSeoSuggestions(null)}
          setTitle={setTitle}
          isFeatured={isFeatured}
          setIsFeatured={setIsFeatured}
          isPage={isPage}
          setIsPage={setIsPage}
          handleDeletePost={handleDeletePost}
          canDelete={!isAuthor}
          onOpenSeoPreview={() => setShowSeoPreviewModal(true)}
          canonicalUrl={canonicalUrl}
          setCanonicalUrl={setCanonicalUrl}
          publishedAt={publishedAt}
          setPublishedAt={setPublishedAt}
          scheduledAt={scheduledAt}
          postStatus={status}
        />
      </div>

      {/* Modals */}
      {recoveryComparison && (
        <StudioRecoveryDialog browserDraft={draftContent} languageCode={activeLang}
          savedDraft={recoveryComparison.variant.studioDraft?.content ?? recoveryComparison.variant}
          browserSettings={draftContent.postSettings}
          savedSettings={{
            ...studioPostSettings(recoveryComparison.post),
            ...(recoveryComparison.variant.studioDraft?.content.postSettingsVersion === recoveryComparison.post.updatedAt
              ? recoveryComparison.variant.studioDraft?.content.postSettings : undefined),
          }}
          onKeep={() => resolveRecovery(true)} onUseSaved={() => resolveRecovery(false)}
          onClose={() => { setRecoveryComparison(null); requestAnimationFrame(() => compareTrigger.current?.focus()) }} />
      )}
      {showPublishReview && (
        <PublishStoryDialog
          title={title} slug={slug} suggestedSlug={suggestedSlug} language={activeLang}
          featuredImageUrl={featuredImageUrl} tags={publishTagNames} busy={saving}
          description={description}
          tagOptions={tagCatalog}
          selectedTagIds={draftTagIds ?? post.tags.map(tag => tag.id)}
          scheduledAt={scheduledAt}
          updating={status === 'PUBLISHED'} error={error}
          onSlugChange={value => { setError(''); setSlug(value) }}
          onDescriptionChange={setDescription}
          onTagIdsChange={setDraftTagIds}
          onFeaturedImageUrlChange={setFeaturedImageUrl}
          onClose={() => setShowPublishReview(false)}
          onPreview={() => { setShowPublishReview(false); setEditorMode('preview') }}
          onSharePreview={() => { setShowPublishReview(false); setShowSeoPreviewModal(true) }}
          onSettings={() => { setShowPublishReview(false); setShowSettingsSidebar(true) }}
          onSchedule={status === 'PUBLISHED' ? undefined : scheduledAt => void saveWorkingDraft('SCHEDULED', scheduledAt)}
          onConfirm={() => void saveWorkingDraft('PUBLISHED')}
        />
      )}
      <SeoPreviewModal
        isOpen={showSeoPreviewModal}
        onClose={() => setShowSeoPreviewModal(false)}
        blogId={blogId}
        postId={postId}
        blogTitle={blog?.title || ''}
        subdomain={blog?.subdomain || ''}
        customDomain={blog?.customDomain}
        activeLang={activeLang}
        title={title}
        setTitle={setTitle}
        slug={slug}
        setSlug={setSlug}
        description={description}
        excerptPreview={contentPreview}
        suggestedDescription={activeSeoSuggestions?.metaDescription}
        setDescription={setDescription}
        featuredImageUrl={featuredImageUrl}
        setFeaturedImageUrl={setFeaturedImageUrl}
        canonicalUrl={canonicalUrl}
        setCanonicalUrl={setCanonicalUrl}
        handleGenerateSeo={handleGenerateSeo}
        generatingSeo={generatingSeo}
        seoProviderNote={seoProviderNote}
        seoUnavailable={seoUnavailable}
      />
      <AddLanguageModal
        isOpen={showAddLangModal}
        onClose={() => setShowAddLangModal(false)}
        newLangCode={newLangCode}
        setNewLangCode={setNewLangCode}
        onAdd={handleAddLanguageVariant}
        existingLanguages={post?.variants?.map((v) => v.languageCode) || []}
      />

      <AiTranslateModal
        isOpen={showAiTranslateModal}
        onClose={() => {
          setShowAiTranslateModal(false)
          setTranslationPreview(null)
          setTranslationSource(null)
          setTranslationError('')
        }}
        activeLang={activeLang}
        aiStatus={aiStatus}
        targetAiLang={targetAiLang}
        setTargetAiLang={setTargetAiLang}
        translating={translating}
        onTranslate={handleAiTranslate}
        preview={translationPreview}
        source={translationSource}
        onChangePreview={setTranslationPreview}
        onSavePreview={handleSaveTranslation}
        error={translationError}
        existingLanguages={post?.variants?.map((v) => v.languageCode) || []}
      />

      <SendNewsletterModal
        isOpen={showNewsletterModal}
        onClose={() => setShowNewsletterModal(false)}
        activeLang={activeLang}
        title={title}
        newsletterSubject={newsletterSubject}
        setNewsletterSubject={setNewsletterSubject}
        sendingNewsletter={sendingNewsletter}
        onSend={handleSendNewsletter}
      />

      <PostRevisionsModal
        isOpen={showRevisionsModal}
        onClose={() => setShowRevisionsModal(false)}
        activeLang={activeLang}
        loadingRevisions={loadingRevisions || revisionsLanguage !== activeLang}
        loadError={revisionsLanguage === activeLang ? revisionError : ''}
        onRetry={() => setRevisionAttempt(attempt => attempt + 1)}
        revisions={revisionsLanguage === activeLang ? revisions : []}
        selectedRevision={revisionsLanguage === activeLang ? selectedRevision : null}
        setSelectedRevision={setSelectedRevision}
        restoringRevision={restoringRevision}
        currentDraft={draftContent}
        onRestore={handleRestoreRevision}
      />

      <KeyboardShortcutsModal
        isOpen={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
      />
    </div>
  )
}
