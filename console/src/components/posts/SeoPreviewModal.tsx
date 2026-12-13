'use client'

import React, { useState, useEffect } from 'react'
import {
  Search,
  Share2,
  Globe,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Copy,
  Check,
  Link as LinkIcon,
  FileText,
} from 'lucide-react'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { TextArea } from '@astryxdesign/core/TextArea'
import type { PostContentPreviewState } from '@/lib/usePostContentPreview'
import { TextInput } from '@astryxdesign/core/TextInput'

interface SeoPreviewModalProps {
  isOpen: boolean
  onClose: () => void
  blogId: number
  postId: number
  blogTitle: string
  subdomain: string
  customDomain?: string | null
  activeLang: string
  title: string
  setTitle: (t: string) => void
  slug: string
  setSlug: (s: string) => void
  description: string
  excerptPreview?: PostContentPreviewState
  suggestedDescription?: string
  setDescription: (d: string) => void
  featuredImageUrl: string
  setFeaturedImageUrl: (url: string) => void
  canonicalUrl: string
  setCanonicalUrl: (url: string) => void
  handleGenerateSeo?: () => void
  generatingSeo?: boolean
  seoProviderNote?: string
  seoUnavailable?: boolean
}

export default function SeoPreviewModal({
  isOpen,
  onClose,
  blogId,
  postId,
  blogTitle,
  subdomain,
  customDomain,
  activeLang,
  title,
  setTitle,
  slug,
  setSlug,
  description,
  excerptPreview,
  suggestedDescription,
  setDescription,
  featuredImageUrl,
  setFeaturedImageUrl,
  canonicalUrl,
  setCanonicalUrl,
  handleGenerateSeo,
  generatingSeo = false,
  seoProviderNote,
  seoUnavailable = false,
}: SeoPreviewModalProps) {
  const [activeTab, setActiveTab] = useState<'google' | 'social' | 'meta' | 'checklist'>('google')
  const [deviceView, setDeviceView] = useState<'desktop' | 'mobile'>('desktop')
  const [socialPlatform, setSocialPlatform] = useState<'twitter' | 'facebook' | 'linkedin'>('twitter')
  const [copiedUrl, setCopiedUrl] = useState(false)

  if (!isOpen) return null

  const domain = customDomain || `${subdomain || 'blog'}.localhost`
  const publicPostUrl = `https://${domain}/${slug || 'post-slug'}`
  const ogPreviewApiUrl = `/api/console/blogs/${blogId}/posts/${postId}/og-preview?language=${activeLang}`

  // Character Metrics
  const titleLen = title.length
  const effectiveDescription = description.trim() ? description :
    excerptPreview?.status === 'ready' ? excerptPreview.data.excerpt ?? '' : ''
  const descLen = effectiveDescription.length

  const titleStatus =
    titleLen === 0
      ? 'empty'
      : titleLen >= 40 && titleLen <= 60
      ? 'optimal'
      : titleLen < 40
      ? 'short'
      : 'long'

  const descStatus =
    descLen === 0
      ? 'empty'
      : descLen >= 120 && descLen <= 160
      ? 'optimal'
      : descLen < 120
      ? 'short'
      : 'long'

  // Scorecard calculation
  let score = 0
  if (titleLen >= 30 && titleLen <= 65) score += 25
  else if (titleLen > 0) score += 15

  if (descLen >= 100 && descLen <= 165) score += 25
  else if (descLen > 0) score += 15

  if (featuredImageUrl || postId) score += 25 // Cover image or dynamic SVG
  if (slug && /^[a-z0-9-]+$/.test(slug)) score += 25

  const copyUrl = () => {
    navigator.clipboard.writeText(publicPostUrl)
    setCopiedUrl(true)
    setTimeout(() => setCopiedUrl(false), 2000)
  }

  return (
    <Dialog isOpen={isOpen} onOpenChange={(open) => !open && onClose()} purpose="info" width={896}>
      <DialogHeader
        title="SEO & Social Share Preview"
        subtitle="Simulate how your article appears across search engines and social platforms."
        onOpenChange={onClose}
        startContent={
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-100 text-zinc-900">
            <Globe className="h-5 w-5" />
          </div>
        }
        endContent={
          <div className="flex items-center gap-2">
            <Badge
              label={`SEO Score: ${score}/100`}
              variant={score >= 80 ? 'success' : score >= 50 ? 'warning' : 'error'}
            />
            <Badge label={activeLang.toUpperCase()} variant="gray" />
          </div>
        }
      />

      {/* Tab Navigation */}
      <div className="flex items-center justify-between border-b border-zinc-200 px-6 bg-white overflow-x-auto">
        <TabList role="tablist" value={activeTab} onChange={(v) => setActiveTab(v as typeof activeTab)} hasDivider={false} size="sm">
          <Tab value="google" label="Google SERP" icon={<Search className="h-3.5 w-3.5" />} />
          <Tab value="social" label="Social Cards" icon={<Share2 className="h-3.5 w-3.5" />} />
          <Tab value="meta" label="Metadata & Canonical" icon={<FileText className="h-3.5 w-3.5" />} />
          <Tab value="checklist" label="Audit Checklist" icon={<CheckCircle2 className="h-3.5 w-3.5" />} />
        </TabList>

        <div className="py-2">
          <Button
            label={copiedUrl ? 'Copied!' : 'Copy URL'}
            variant="secondary"
            size="sm"
            icon={copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            tooltip="Copy public URL"
            onClick={copyUrl}
          />
        </div>
      </div>

      {/* Modal Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-console-paper">
        {/* TAB 1: GOOGLE SERP PREVIEW */}
        {activeTab === 'google' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                  Search Engine Result Page (SERP)
                </h3>
                <p className="text-xs text-zinc-500">
                  Real-time simulation of Google search snippet on desktop and mobile.
                </p>
              </div>

              <SegmentedControl
                label="Preview device"
                value={deviceView}
                onChange={(v) => setDeviceView(v as typeof deviceView)}
                size="sm"
              >
                <SegmentedControlItem value="desktop" label="Desktop" />
                <SegmentedControlItem value="mobile" label="Mobile" />
              </SegmentedControl>
            </div>

            {/* SERP Card Container */}
            <div
              className={`mx-auto rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition-all ${
                deviceView === 'mobile' ? 'max-w-md' : 'w-full'
              }`}
            >
              {/* SERP Header / Breadcrumb */}
              <div className="flex items-center gap-2 mb-1.5">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-100 text-[10px] font-bold text-zinc-700">
                  {blogTitle ? blogTitle.charAt(0).toUpperCase() : 'T'}
                </div>
                <div className="leading-tight">
                  <div className="text-[12px] font-medium text-zinc-800">
                    {blogTitle || 'My Publication'}
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate max-w-sm">
                    https://{domain} &rsaquo; {slug || 'post-slug'}
                  </div>
                </div>
              </div>

              {/* SERP Title */}
              <h4 className="text-lg font-medium text-[#1a0dab] hover:underline cursor-pointer leading-snug line-clamp-2">
                {title || 'Untitled Post Title'} - {blogTitle || 'My Publication'}
              </h4>

              {/* SERP Meta Description */}
              <p className="mt-1 text-sm text-[#4d5156] leading-normal line-clamp-3">
                {effectiveDescription || (
                  <span className="italic text-zinc-400">No excerpt to preview yet.</span>
                )}
              </p>
            </div>

            {/* SERP Metrics Indicators */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-zinc-700">Title Length</span>
                  <span
                    className={`font-mono font-semibold ${
                      titleStatus === 'optimal'
                        ? 'text-emerald-600'
                        : titleStatus === 'short'
                        ? 'text-console-warning'
                        : 'text-console-danger'
                    }`}
                  >
                    {titleLen} / 60 chars
                  </span>
                </div>
                <div className="w-full bg-zinc-100 h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      titleStatus === 'optimal'
                        ? 'bg-emerald-500'
                        : titleStatus === 'short'
                        ? 'bg-amber-400'
                        : 'bg-red-500'
                    }`}
                    style={{ width: `${Math.min(100, (titleLen / 60) * 100)}%` }}
                  />
                </div>
                <p className="text-[11px] text-zinc-500 mt-1.5">
                  {titleStatus === 'optimal'
                    ? 'Optimal length! Your title fits cleanly on both desktop and mobile search snippets.'
                    : titleStatus === 'short'
                    ? 'A bit short. Consider adding high-relevance keywords to attract more readers.'
                    : 'Too long. Google may truncate your title with ellipses (...) in search results.'}
                </p>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-zinc-700">Meta Description Length</span>
                  <span
                    className={`font-mono font-semibold ${
                      descStatus === 'optimal'
                        ? 'text-emerald-600'
                        : descStatus === 'short'
                        ? 'text-console-warning'
                        : 'text-console-danger'
                    }`}
                  >
                    {descLen} / 160 chars
                  </span>
                </div>
                <div className="w-full bg-zinc-100 h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      descStatus === 'optimal'
                        ? 'bg-emerald-500'
                        : descStatus === 'short'
                        ? 'bg-amber-400'
                        : 'bg-red-500'
                    }`}
                    style={{ width: `${Math.min(100, (descLen / 160) * 100)}%` }}
                  />
                </div>
                <p className="text-[11px] text-zinc-500 mt-1.5">
                  {descStatus === 'optimal'
                    ? 'Great summary! Fits within standard search engine snippet boundaries.'
                    : descStatus === 'short'
                    ? 'Under 120 characters. Elaborate slightly to improve search click-through rate.'
                    : 'Over 160 characters. Search engines will cut off the trailing sentence.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SOCIAL CARDS PREVIEW */}
        {activeTab === 'social' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                  Social Media Card Simulator
                </h3>
                <p className="text-xs text-zinc-500">
                  Verify how your article appears when shared on Twitter (X), Facebook, and LinkedIn.
                </p>
              </div>

              {/* Platform Selector */}
              <SegmentedControl
                label="Social platform"
                value={socialPlatform}
                onChange={(v) => setSocialPlatform(v as typeof socialPlatform)}
                size="sm"
              >
                <SegmentedControlItem value="twitter" label="Twitter / X" />
                <SegmentedControlItem value="facebook" label="Facebook" />
                <SegmentedControlItem value="linkedin" label="LinkedIn" />
              </SegmentedControl>
            </div>

            {/* TWITTER (X) CARD */}
            {socialPlatform === 'twitter' && (
              <div className="max-w-lg mx-auto rounded-2xl border border-zinc-800 bg-black text-white p-4 shadow-lg space-y-3">
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 rounded-full bg-zinc-800 flex items-center justify-center font-bold text-sm">
                    {blogTitle ? blogTitle.charAt(0) : 'T'}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white flex items-center gap-1">
                      <span>{blogTitle || 'My Publication'}</span>
                      <span className="text-zinc-500 font-normal">@{subdomain || 'toplog'}</span>
                    </div>
                    <div className="text-[11px] text-zinc-400">Just now</div>
                  </div>
                </div>

                {/* Shared Post Card */}
                <div className="rounded-xl overflow-hidden border border-zinc-800 bg-zinc-950">
                  <div className="relative aspect-[1.91/1] bg-zinc-900 overflow-hidden">
                    {featuredImageUrl ? (
                      <img
                        src={featuredImageUrl}
                        alt={title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={ogPreviewApiUrl}
                        alt="Dynamic Social Card"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute bottom-2 left-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-mono font-medium text-white">
                      {domain}
                    </div>
                  </div>
                  <div className="p-3 space-y-1">
                    <div className="text-xs text-zinc-400 truncate">{domain}</div>
                    <div className="text-sm font-semibold text-white line-clamp-1">{title || 'Untitled Post'}</div>
                    <div className="text-xs text-zinc-400 line-clamp-2">
                      {effectiveDescription || 'Read the full story on our publication.'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* FACEBOOK CARD */}
            {socialPlatform === 'facebook' && (
              <div className="max-w-lg mx-auto rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3">
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm">
                    {blogTitle ? blogTitle.charAt(0) : 'T'}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-zinc-900">{blogTitle || 'My Publication'}</div>
                    <div className="text-[10px] text-zinc-400">Published &bull; Public</div>
                  </div>
                </div>

                {/* Facebook Link Card */}
                <div className="rounded-lg overflow-hidden border border-zinc-200 bg-console-selection">
                  <div className="aspect-[1.91/1] bg-zinc-100 overflow-hidden">
                    {featuredImageUrl ? (
                      <img src={featuredImageUrl} alt={title} className="w-full h-full object-cover" />
                    ) : (
                      <img src={ogPreviewApiUrl} alt="Social Card" className="w-full h-full object-cover" />
                    )}
                  </div>
                  <div className="p-3 space-y-0.5">
                    <div className="text-[10px] uppercase font-semibold text-zinc-500 tracking-wider">
                      {domain.toUpperCase()}
                    </div>
                    <div className="text-sm font-bold text-zinc-900 line-clamp-1 leading-snug">
                      {title || 'Untitled Post'}
                    </div>
                    <div className="text-xs text-zinc-600 line-clamp-2">
                      {effectiveDescription || 'Read the full story on our publication.'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* LINKEDIN CARD */}
            {socialPlatform === 'linkedin' && (
              <div className="max-w-lg mx-auto rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3">
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 rounded-md bg-[#0a66c2] text-white flex items-center justify-center font-bold text-sm">
                    in
                  </div>
                  <div>
                    <div className="text-xs font-bold text-zinc-900">{blogTitle || 'My Publication'}</div>
                    <div className="text-[10px] text-zinc-400">Engineering & Tech Publication</div>
                  </div>
                </div>

                {/* LinkedIn Shared Link Card */}
                <div className="rounded-lg overflow-hidden border border-zinc-200 bg-white">
                  <div className="aspect-[1.91/1] bg-zinc-100 overflow-hidden">
                    {featuredImageUrl ? (
                      <img src={featuredImageUrl} alt={title} className="w-full h-full object-cover" />
                    ) : (
                      <img src={ogPreviewApiUrl} alt="Social Card" className="w-full h-full object-cover" />
                    )}
                  </div>
                  <div className="p-3 bg-zinc-50 space-y-0.5">
                    <div className="text-xs font-bold text-zinc-900 line-clamp-1">
                      {title || 'Untitled Post'}
                    </div>
                    <div className="text-[11px] text-zinc-500">{domain} &bull; 4 min read</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: METADATA & CANONICAL SETTINGS */}
        {activeTab === 'meta' && (
          <div className="space-y-4 max-w-2xl mx-auto">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                Search Engine Metadata Configuration
              </h3>
              <p className="text-xs text-zinc-500">
                Fine-tune your title, slug, description, and canonical URL settings for maximum organic reach.
              </p>
            </div>

            {/* SEO Title Input */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-700">
                  SEO Title ({activeLang.toUpperCase()})
                </span>
                <span className={`text-[10px] font-mono ${titleLen > 60 ? 'text-console-danger font-bold' : 'text-console-muted'}`}>
                  {titleLen} / 60
                </span>
              </div>
              <TextInput
                type="text"
                label={`SEO Title (${activeLang.toUpperCase()})`}
                isLabelHidden
                value={title}
                onChange={setTitle}
                placeholder="Primary search title..."
                htmlName="seoTitle"
              />
            </div>

            {/* Slug Input */}
            <TextInput
              type="text"
              label="URL Slug"
              value={slug}
              onChange={(value) => setSlug(value.toLowerCase().replace(/\s+/g, '-'))}
              placeholder="post-slug"
              htmlName="seoSlug"
              description={`Public URL: https://${domain}/${slug || 'post-slug'}`}
            />

            {/* Meta Description Textarea */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-700">
                  Meta Description ({activeLang.toUpperCase()})
                </span>
                <div className="flex items-center gap-2">
                  {handleGenerateSeo && (
                    <Button
                      label={generatingSeo ? 'Generating...' : 'AI Optimize'}
                      variant="ghost"
                      size="sm"
                      icon={<Sparkles className="h-3 w-3" />}
                      isDisabled={generatingSeo || seoUnavailable}
                      onClick={handleGenerateSeo}
                    />
                  )}
                  <span className={`text-[10px] font-mono ${description.length > 160 ? 'text-console-danger font-bold' : 'text-console-muted'}`}>
                    {description.length} / 160
                  </span>
                </div>
              </div>
              {seoProviderNote && <p className="text-sm text-console-muted">{seoProviderNote}</p>}
              <TextArea
                label={`Meta Description (${activeLang.toUpperCase()})`}
                isLabelHidden
                value={description}
                onChange={setDescription}
                placeholder="Summarize the core premise of your article in 120-160 characters..."
                rows={3}
              />
              {suggestedDescription && (
                <div className="mt-2 space-y-1.5">
                  <p className="break-words text-xs text-zinc-700">{suggestedDescription}</p>
                  <Button label="Use suggested excerpt" variant="secondary" size="sm"
                    onClick={() => setDescription(suggestedDescription)} />
                </div>
              )}
            </div>

            {/* Canonical URL Input */}
            <div className="space-y-1 rounded-xl border border-zinc-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                  <LinkIcon className="h-3.5 w-3.5 text-zinc-500" />
                  <span>Canonical URL Override</span>
                </span>
                <span className="text-[10px] font-mono text-zinc-400">Optional</span>
              </div>
              <p className="text-[11px] text-zinc-500 leading-normal">
                If this article was syndicated from another publication (e.g. Medium, Substack, or personal site), specify the original canonical link here to avoid duplicate content search penalties.
              </p>
              <TextInput
                type="url"
                label="Canonical URL Override"
                isLabelHidden
                value={canonicalUrl}
                onChange={setCanonicalUrl}
                placeholder="https://myblog.com/original-article"
                htmlName="canonicalUrl"
              />
            </div>

            {/* Cover Image Input */}
            <TextInput
              type="text"
              label="Featured Cover / OpenGraph Image URL"
              value={featuredImageUrl}
              onChange={setFeaturedImageUrl}
              placeholder="https://... or uploaded asset URL"
              htmlName="featuredImageUrl"
              description="When left blank, TopLog automatically renders a dynamic SVG social card."
            />
          </div>
        )}

        {/* TAB 4: SEO CHECKLIST */}
        {activeTab === 'checklist' && (
          <div className="space-y-4 max-w-2xl mx-auto">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                SEO Readiness Audit
              </h3>
              <p className="text-xs text-zinc-500">
                Pre-publish checklist ensuring your article adheres to search engine indexing guidelines.
              </p>
            </div>

            <div className="space-y-3">
              {/* Check 1: Title */}
              <div className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-white p-3.5">
                {titleLen >= 30 && titleLen <= 65 ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-zinc-900">
                    Title Length ({titleLen} characters)
                  </div>
                  <p className="text-xs text-zinc-500">
                    {titleLen >= 30 && titleLen <= 65
                      ? 'Title length is well-balanced and fits standard SERP displays.'
                      : 'Aim for 40 to 60 characters so the title conveys the full context without being cut off.'}
                  </p>
                </div>
              </div>

              {/* Check 2: Meta Description */}
              <div className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-white p-3.5">
                {descLen >= 100 && descLen <= 165 ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-zinc-900">
                    Meta Description ({descLen} characters)
                  </div>
                  <p className="text-xs text-zinc-500">
                    {descLen >= 100 && descLen <= 165
                      ? 'Optimal length for search snippets and social media previews.'
                      : 'A descriptive summary between 120 and 160 characters maximizes search click-through rates.'}
                  </p>
                </div>
              </div>

              {/* Check 3: Social & Cover Image */}
              <div className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-white p-3.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-zinc-900">
                    OpenGraph Social Image
                  </div>
                  <p className="text-xs text-zinc-500">
                    {featuredImageUrl
                      ? 'Custom cover image configured for social feeds.'
                      : 'Dynamic SVG OpenGraph card enabled. TopLog will automatically generate a social banner on share.'}
                  </p>
                </div>
              </div>

              {/* Check 4: URL Slug Format */}
              <div className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-white p-3.5">
                {slug && /^[a-z0-9-]+$/.test(slug) ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-zinc-900">
                    Clean URL Slug (/{slug || '...'})
                  </div>
                  <p className="text-xs text-zinc-500">
                    {slug && /^[a-z0-9-]+$/.test(slug)
                      ? 'Slug is clean, SEO-friendly, and contains only lowercase alphanumeric characters and hyphens.'
                      : 'Ensure the slug uses only lowercase letters, numbers, and hyphens without spaces or special symbols.'}
                  </p>
                </div>
              </div>

              {/* Check 5: Canonical Link Tag */}
              <div className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-white p-3.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-zinc-900">
                    Canonical Link Meta Tag
                  </div>
                  <p className="text-xs text-zinc-500">
                    {canonicalUrl
                      ? `Custom canonical URL points to: ${canonicalUrl}`
                      : `Default canonical URL points to: ${publicPostUrl}`}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal Footer */}
      <div className="flex items-center justify-between border-t border-zinc-200 px-6 py-3.5 bg-zinc-50/80">
        <div className="text-xs text-zinc-500 truncate max-w-md">
          Canonical: <span className="font-mono text-zinc-700">{canonicalUrl || publicPostUrl}</span>
        </div>

        <div className="flex items-center gap-2">
          <Button label="Done" variant="primary" onClick={onClose} />
        </div>
      </div>
    </Dialog>
  )
}
