'use client'

import React from 'react'
import {
  X,
  Trash2,
  ImageIcon,
  Sparkles,
  Star,
  Globe,
  Link as LinkIcon,
  Calendar,
} from 'lucide-react'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { IconButton } from '@astryxdesign/core/IconButton'
import { TextArea } from '@astryxdesign/core/TextArea'
import { TextInput } from '@astryxdesign/core/TextInput'
import type { PostContentPreviewState } from '@/lib/usePostContentPreview'
import { isThaiLanguage } from '@/lib/thai-publishing'
import PostSeriesFields from './PostSeriesFields'
import ThaiTranslationChecklist from './ThaiTranslationChecklist'

interface PostSettingsDrawerProps {
  isOpen: boolean
  onClose: () => void
  featuredImageUrl: string
  setFeaturedImageUrl: (url: string) => void
  fileInputRef: React.RefObject<HTMLInputElement | null>
  handleImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void
  activeLang: string
  title?: string
  slug?: string
  bodyHtml?: string
  tagCount?: number
  seriesOrder?: number | null
  counterpartTitle?: string | null
  description: string
  excerptPreview: PostContentPreviewState
  seriesFields?: React.ComponentProps<typeof PostSeriesFields>
  setDescription: (desc: string) => void
  editorialTools?: React.ReactNode
  handleGenerateSeo: () => void
  generatingSeo: boolean
  seoProviderNote?: string
  seoUnavailable?: boolean
  seoSuggestions: {
    titles?: string[]
    metaDescription?: string
    tags?: string[]
  } | null
  onDismissSeoSuggestions: () => void
  setTitle: (title: string) => void
  isFeatured: boolean
  setIsFeatured: (feat: boolean) => void
  isPage: boolean
  setIsPage: (page: boolean) => void
  handleDeletePost: () => void
  canDelete?: boolean
  onOpenSeoPreview?: () => void
  canonicalUrl?: string
  setCanonicalUrl?: (url: string) => void
  publishedAt?: string | null
  setPublishedAt?: (val: string | null) => void
  scheduledAt?: string | null
  postStatus?: 'DRAFT' | 'PUBLISHED' | 'SCHEDULED'
}

export default function PostSettingsDrawer({
  isOpen,
  onClose,
  featuredImageUrl,
  setFeaturedImageUrl,
  fileInputRef,
  handleImageUpload,
  activeLang,
  title = '',
  slug = '',
  bodyHtml = '',
  tagCount = 0,
  seriesOrder,
  counterpartTitle,
  description,
  excerptPreview,
  seriesFields,
  setDescription,
  editorialTools,
  handleGenerateSeo,
  generatingSeo,
  seoProviderNote,
  seoUnavailable = false,
  seoSuggestions,
  onDismissSeoSuggestions,
  setTitle,
  isFeatured,
  setIsFeatured,
  isPage,
  setIsPage,
  handleDeletePost,
  canDelete = true,
  onOpenSeoPreview,
  canonicalUrl = '',
  setCanonicalUrl,
  publishedAt,
  setPublishedAt,
  scheduledAt,
  postStatus = 'DRAFT',
}: PostSettingsDrawerProps) {
  if (!isOpen) return null
  const manualExcerpt = description.trim() ? description : null
  const previewText = manualExcerpt ?? (excerptPreview.status === 'ready'
    ? excerptPreview.data.excerpt ?? 'Add an opening paragraph or enter a manual description.'
    : excerptPreview.status === 'unavailable' ? 'Excerpt preview is unavailable.' : 'Checking the draft…')

  return (
    <aside className="w-full lg:w-80 xl:w-96 shrink-0 rounded-container border border-neutral-200/90 bg-white p-5 shadow-astryx-low space-y-5">
      <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
        <h3 className="text-sm font-semibold text-console-ink">
          Post settings
        </h3>
        <IconButton
          label="Close post settings"
          variant="ghost"
          size="sm"
          icon={<X className="h-3.5 w-3.5" />}
          onClick={onClose}
        />
      </div>

      {isThaiLanguage(activeLang) && (
        <ThaiTranslationChecklist
          languageCode={activeLang}
          title={title}
          slug={slug}
          description={description}
          bodyHtml={bodyHtml}
          tagCount={tagCount}
          seriesOrder={seriesOrder}
          counterpartTitle={counterpartTitle}
        />
      )}
      {editorialTools}

      {/* SEO & Social Card Preview Trigger */}
      {onOpenSeoPreview && (
        <button
          type="button"
          onClick={onOpenSeoPreview}
          className="w-full flex items-center justify-between p-3 rounded-element border border-neutral-200 bg-neutral-50/80 hover:bg-neutral-100 text-neutral-900 transition group text-left shadow-astryx-low"
        >
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-inner bg-neutral-900 text-white shadow-astryx-low">
              <Globe className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold leading-tight">SEO & social preview</div>
              <div className="text-sm text-neutral-600">Google, Twitter & Facebook cards</div>
            </div>
          </div>
          <span className="rounded-inner border border-neutral-200 bg-white px-2 py-1 text-sm font-semibold text-neutral-700 transition group-hover:bg-neutral-900 group-hover:text-white">
            Preview
          </span>
        </button>
      )}

      {/* Featured Image */}
      <div>
        <label className="mb-2 block text-sm font-medium text-console-ink">
          Featured cover image
        </label>
        {featuredImageUrl ? (
          <div className="relative group mb-2 rounded-element overflow-hidden border border-neutral-200">
            <img
              src={featuredImageUrl}
              alt="Featured"
              className="w-full h-36 object-cover"
            />
            <button
              onClick={() => setFeaturedImageUrl('')}
              className="absolute top-2 right-2 rounded-inner bg-black/60 p-1 text-white hover:bg-black transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        <div className="flex gap-2 items-center">
          <div className="flex-1 min-w-0">
            <TextInput
              type="text"
              label="Featured Cover Image URL"
              isLabelHidden
              value={featuredImageUrl}
              onChange={setFeaturedImageUrl}
              placeholder="https://... or upload"
              htmlName="featuredImageUrlDrawer"
            />
          </div>
          <input
            type="file"
            ref={fileInputRef as any}
            className="hidden"
            accept="image/*"
            onChange={handleImageUpload}
          />
          <IconButton
            label="Upload image from device"
            variant="secondary"
            icon={<ImageIcon className="h-4 w-4" />}
            tooltip="Upload image from device"
            onClick={() => fileInputRef.current?.click()}
          />
        </div>
      </div>

      {/* Meta Description / Excerpt */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <label className="block text-sm font-medium text-console-ink">
            Meta description ({activeLang.toUpperCase()})
          </label>
          <div className="flex items-center gap-2">
            <Button
              label={generatingSeo ? 'Generating...' : 'AI Generate'}
              variant="ghost"
              size="sm"
              icon={<Sparkles className="h-3 w-3 text-blue-600" />}
              isDisabled={generatingSeo || seoUnavailable}
              onClick={handleGenerateSeo}
            />
            <span className={`text-sm ${description.length > 160 ? 'text-console-danger font-bold' : 'text-console-muted'}`}>
              {description.length} / 160
            </span>
          </div>
        </div>
        {seoProviderNote && <p className="mb-2 text-sm text-console-muted">{seoProviderNote}</p>}
        <TextArea
          label={`Meta Description (${activeLang.toUpperCase()})`}
          isLabelHidden
          rows={3}
          value={description}
          onChange={setDescription}
          placeholder="SEO summary and article excerpt..."
        />
        <div className="mt-2 rounded-element border border-neutral-200 bg-neutral-50 p-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-neutral-800">
            <span>Excerpt preview</span>
            <Badge label={manualExcerpt ? 'Manual' : 'Auto'} variant="info" />
          </div>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-neutral-700">{previewText}</p>
        </div>
      </div>

      {seriesFields && !isPage && <PostSeriesFields {...seriesFields} />}

      {/* Canonical URL Override */}
      {setCanonicalUrl && (
        <div>
          <label className="mb-2 flex items-center justify-between text-sm font-medium text-console-ink">
            <span className="flex items-center gap-1">
              <LinkIcon className="h-4 w-4" strokeWidth={1.5} />
              <span>Canonical URL</span>
            </span>
            <span className="text-sm font-normal text-console-muted">Optional</span>
          </label>
          <TextInput
            type="url"
            label="Canonical URL Override"
            isLabelHidden
            value={canonicalUrl || ''}
            onChange={(value) => setCanonicalUrl(value)}
            placeholder="https://original-source.com/post"
            htmlName="canonicalUrlDrawer"
          />
        </div>
      )}

      {/* AI SEO Suggestions */}
      {seoSuggestions && (
        <div className="rounded-element border border-neutral-200 bg-neutral-50 p-3 space-y-2">
          <div className="flex items-center justify-between text-sm font-semibold text-neutral-900">
            <span className="flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" /> AI suggestions
            </span>
            <Button
              label="Dismiss"
              variant="ghost"
              size="sm"
              onClick={onDismissSeoSuggestions}
            />
          </div>
          {seoSuggestions.metaDescription && (
            <div className="space-y-2">
              <p className="break-words text-sm text-neutral-700">{seoSuggestions.metaDescription}</p>
              <Button label="Use suggested excerpt" variant="secondary" size="sm"
                onClick={() => setDescription(seoSuggestions.metaDescription ?? '')} />
            </div>
          )}
          {seoSuggestions.titles && seoSuggestions.titles.length > 0 && (
            <div>
              <span className="mb-1 block text-sm font-semibold text-neutral-600">
                Alternative titles (click to apply)
              </span>
              <div className="space-y-1">
                {seoSuggestions.titles.map((altTitle, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setTitle(altTitle)}
                    className="block w-full truncate rounded-inner border border-neutral-200 bg-white px-2 py-1 text-left text-sm text-neutral-900 transition hover:border-neutral-300 hover:bg-neutral-100 hover:text-blue-900"
                    title={altTitle}
                  >
                    {altTitle}
                  </button>
                ))}
              </div>
            </div>
          )}
          {seoSuggestions.tags && seoSuggestions.tags.length > 0 && (
            <div>
              <span className="mb-1 block text-sm font-semibold text-neutral-600">
                Suggested tags
              </span>
              <div className="flex flex-wrap gap-1">
                {seoSuggestions.tags.map((tag, idx) => (
                  <Badge key={idx} label={`#${tag}`} variant="gray" />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Publication Date & Scheduling */}
      {setPublishedAt && (
          <div className="space-y-2 pt-3 border-t border-neutral-100">
          <label className="flex items-center justify-between text-sm font-medium text-console-ink">
            <span className="flex items-center gap-1">
              <Calendar className="h-4 w-4" strokeWidth={1.5} />
              <span>Publish date</span>
            </span>
            <span className="text-sm font-normal text-console-muted">
              {postStatus === 'SCHEDULED' ? 'Scheduled' : 'Backdating'}
            </span>
          </label>

          {postStatus === 'SCHEDULED' && scheduledAt ? (
            <div className="rounded-element bg-neutral-50 border border-neutral-200 p-2 text-sm text-neutral-900">
              <div className="font-semibold">Scheduled for:</div>
              <div className="mt-1 font-mono text-[11px] text-neutral-600">
                {new Date(scheduledAt).toLocaleString()}
              </div>
            </div>
          ) : (
            <div>
              <label className="sr-only mb-2 block text-[11px] font-mono font-medium uppercase tracking-wider text-neutral-500">
                Publish date picker
              </label>
              <input
                type="datetime-local"
                value={
                  publishedAt
                    ? new Date(publishedAt).toISOString().slice(0, 16)
                    : ''
                }
                onChange={(e) => {
                  if (e.target.value) {
                    setPublishedAt(new Date(e.target.value).toISOString())
                  } else {
                    setPublishedAt(null)
                  }
                }}
                className="w-full rounded-element border border-neutral-200 px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900"
              />
              <p className="mt-1 text-sm text-neutral-600">
                Customize publish date or backdate imported stories.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Visibility & Flags */}
      <div className="space-y-2 pt-3 border-t border-neutral-100">
        <div className="flex items-center gap-2">
          <CheckboxInput
            label="Featured article"
            isLabelHidden
            value={isFeatured}
            onChange={(checked) => setIsFeatured(checked)}
            htmlName="isFeatured"
          />
          <span className="flex items-center gap-2 text-sm font-medium text-neutral-700">
            <Star className="h-4 w-4 fill-amber-500 text-amber-500" strokeWidth={1.5} /> Featured article
          </span>
        </div>

        <CheckboxInput
          label="Static page (no dates)"
          value={isPage}
          onChange={(checked) => setIsPage(checked)}
          htmlName="isPage"
        />
      </div>

      {canDelete && (
        <div className="pt-4 border-t border-neutral-100">
          <Button
            label="Delete post"
            variant="destructive"
            icon={<Trash2 className="h-3.5 w-3.5" />}
            width="100%"
            onClick={handleDeletePost}
          />
        </div>
      )}
    </aside>
  )
}
