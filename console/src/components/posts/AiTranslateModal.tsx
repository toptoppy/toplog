'use client'

import React, { useEffect } from 'react'
import { Sparkles, Check } from 'lucide-react'
import { AiStatus } from '@/lib/types'
import type { TranslationPreview } from '@/lib/api'
import TipTapEditor from '@/components/editor/TipTapEditor'
import { SUPPORTED_LANGUAGES, getLanguageOption } from '@/lib/constants'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { TextArea } from '@astryxdesign/core/TextArea'
import { TextInput } from '@astryxdesign/core/TextInput'

interface AiTranslateModalProps {
  isOpen: boolean
  onClose: () => void
  activeLang: string
  aiStatus: AiStatus | null
  targetAiLang: string
  setTargetAiLang: (code: string) => void
  translating: boolean
  onTranslate: () => void
  preview?: TranslationPreview | null
  onChangePreview?: (preview: TranslationPreview) => void
  onSavePreview?: () => void
  error?: string
  existingLanguages?: string[]
}

export default function AiTranslateModal({
  isOpen,
  onClose,
  activeLang,
  aiStatus,
  targetAiLang,
  setTargetAiLang,
  translating,
  onTranslate,
  preview,
  onChangePreview,
  onSavePreview,
  error,
  existingLanguages = [],
}: AiTranslateModalProps) {
  // Automatically select the counterpart language if not already set or invalid
  useEffect(() => {
    if (!isOpen) return
    const active = (activeLang || '').toLowerCase()
    // Counterpart selection: if active is 'en', counterpart is 'th', and vice versa
    const candidate = active === 'en' ? 'th' : 'en'
    if (!targetAiLang || targetAiLang === active) {
      setTargetAiLang(candidate)
    }
  }, [isOpen, activeLang, targetAiLang, setTargetAiLang])

  if (!isOpen) return null

  const activeOption = getLanguageOption(activeLang)
  const targetOption = getLanguageOption(targetAiLang)
  const canTranslate = !translating && aiStatus?.configured && aiStatus.editorialEnabled !== false && Boolean(targetAiLang) &&
    targetAiLang !== activeLang.toLowerCase() && !existingLanguages.includes(targetAiLang)

  return (
    <Dialog isOpen={isOpen} onOpenChange={(open) => !open && !translating && onClose()} purpose="form" width={preview ? 760 : 448}>
      <DialogHeader
        title={preview ? 'Review translation' : 'AI Auto-Translate'}
        subtitle={`Translate from ${activeOption.flag} ${activeOption.label} (${activeOption.code.toUpperCase()})`}
        onOpenChange={() => !translating && onClose()}
        startContent={
          <div className="rounded-element border border-console-line bg-console-selection p-3 text-console-accent shadow-astryx-low">
            <Sparkles className="h-5 w-5" />
          </div>
        }
        endContent={
          aiStatus?.editorialEnabled === false ? <Badge label="AI editing is disabled for this blog" variant="warning" /> :
          aiStatus?.configured ? (
            <Badge
              label={`${aiStatus.provider}: ${aiStatus.model}`}
              variant="success"
              icon={<span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
            />
          ) : (
            <Badge label="Requires AI Configuration in Settings" variant="warning" />
          )
        }
      />

      {error && <p role="alert" className="mt-3 text-sm text-console-danger">{error}</p>}
      {preview ? (
        <fieldset disabled={translating} className="mt-4 max-h-[60vh] space-y-3 overflow-auto">
          <legend className="text-sm font-semibold">
            {activeOption.label} → {getLanguageOption(preview.targetLanguage).label}
          </legend>
          <p className="text-sm text-console-muted">
            Review the translation from the saved source revision. Keep links and code intact; you can make structural edits in the draft after saving.
          </p>
          <TextInput label="Title" value={preview.title}
            onChange={title => onChangePreview?.({ ...preview, title })} />
          <TextInput label="URL slug" value={preview.slug}
            onChange={slug => onChangePreview?.({ ...preview, slug })} />
          {preview.description != null && <TextArea label="Description" value={preview.description}
            onChange={description => onChangePreview?.({ ...preview, description })} />}
          <div inert={translating}>
            <TipTapEditor embedded preserveSourceMarkup content={preview.contentHtml} languageCode={preview.targetLanguage}
              onChange={contentHtml => onChangePreview?.({ ...preview, contentHtml })} />
          </div>
        </fieldset>
      ) : <div className="mt-4 space-y-4">
        <fieldset>
          <legend className="mb-2 block text-sm font-medium text-console-ink">
            Select target language
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const isCurrentSource = lang.code === activeLang.toLowerCase()
              const isAlreadyCreated = existingLanguages.includes(lang.code) && !isCurrentSource
              const isSelected = targetAiLang === lang.code

              return (
                <button
                  key={lang.code}
                  type="button"
                  disabled={translating || isCurrentSource || isAlreadyCreated}
                  aria-pressed={isSelected}
                  onClick={() => setTargetAiLang(lang.code)}
                  className={`flex flex-col items-start p-3 rounded-element border text-left transition ${
                    isCurrentSource
                      ? 'border-console-line bg-console-paper opacity-60 cursor-not-allowed'
                      : isSelected
                      ? 'border-console-accent bg-console-accent text-white shadow-astryx-low ring-1 ring-console-accent'
                      : 'border-console-line bg-console-panel text-console-ink shadow-astryx-low hover:border-console-muted'
                  }`}
                >
                  <div className="flex items-center justify-between w-full mb-1">
                    <span className="text-xl">{lang.flag}</span>
                    {isSelected && !isCurrentSource && (
                      <Check className="h-3.5 w-3.5 text-white" />
                    )}
                    {isCurrentSource && (
                    <span className="rounded-inner bg-console-selection px-2 py-1 text-sm font-medium text-console-muted">
                        Source
                      </span>
                    )}
                    {isAlreadyCreated && !isCurrentSource && (
                      <span className="text-sm text-console-muted">
                        Exists
                      </span>
                    )}
                  </div>
                  <span className={`text-sm font-semibold ${isSelected && !isCurrentSource ? 'text-white' : 'text-console-ink'}`}>
                    {lang.nativeName}
                  </span>
                  <span className={`text-sm ${isSelected && !isCurrentSource ? 'text-white/90' : 'text-console-muted'}`}>
                    {lang.label} ({lang.code.toUpperCase()})
                  </span>
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="rounded-element border border-console-line bg-console-paper p-4 text-sm text-console-muted shadow-astryx-low space-y-2">
          <p>{aiStatus?.provider ?? 'The configured AI provider'} receives the saved source text and generates a {targetOption.label} translation for review.</p>
          <p>Save the translation as a draft when you’re ready.</p>
        </div>
      </div>}

      <div className="mt-6 flex items-center justify-end gap-2 border-t border-console-line pt-3">
        <Button label="Cancel" variant="ghost" isDisabled={translating} onClick={onClose} />
        {preview ? <Button
          label={translating ? 'Saving translation…' : 'Save as draft'}
          variant="primary"
          isDisabled={translating || !preview.title.trim() || !preview.slug.trim()}
          onClick={onSavePreview}
        /> : <Button
          label={translating ? `Translating into ${targetOption.label}...` : `Translate to ${targetOption.label}`}
          variant="primary"
          icon={<Sparkles className="h-4 w-4" />}
          isDisabled={!canTranslate}
          onClick={onTranslate}
        />}
      </div>
    </Dialog>
  )
}
