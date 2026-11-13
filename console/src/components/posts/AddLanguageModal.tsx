'use client'

import React from 'react'
import { SUPPORTED_LANGUAGES } from '@/lib/constants'
import { Check } from 'lucide-react'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'

interface AddLanguageModalProps {
  isOpen: boolean
  onClose: () => void
  newLangCode: string
  setNewLangCode: (code: string) => void
  onAdd: () => void
  existingLanguages?: string[]
}

export default function AddLanguageModal({
  isOpen,
  onClose,
  newLangCode,
  setNewLangCode,
  onAdd,
  existingLanguages = [],
}: AddLanguageModalProps) {
  if (!isOpen) return null

  const canAdd = Boolean(newLangCode) && !existingLanguages.includes(newLangCode)

  return (
    <Dialog isOpen={isOpen} onOpenChange={(open) => !open && onClose()} purpose="form" width={384}>
      <DialogHeader
        title="Add Language Variant"
        subtitle="Select a language to create a localized translation for this post."
        onOpenChange={onClose}
      />

      <div className="mt-4 space-y-2">
        {SUPPORTED_LANGUAGES.map((lang) => {
          const isAlreadyAdded = existingLanguages.includes(lang.code)
          const isSelected = newLangCode === lang.code

          return (
            <button
              key={lang.code}
              type="button"
              disabled={isAlreadyAdded}
              onClick={() => setNewLangCode(lang.code)}
              className={`w-full flex items-center justify-between p-3 rounded-element border text-left transition ${
                isAlreadyAdded
                  ? 'border-neutral-200 bg-neutral-50 opacity-60 cursor-not-allowed'
                  : isSelected
                  ? 'border-neutral-900 bg-neutral-900 text-white shadow-astryx-low'
                  : 'border-neutral-200 hover:border-neutral-400 bg-white text-neutral-800'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="text-2xl">{lang.flag}</span>
                <div>
                  <div className={`text-xs font-semibold ${isSelected ? 'text-white' : 'text-neutral-900'}`}>
                    {lang.nativeName} ({lang.label})
                  </div>
                  <div className={`text-[10px] font-mono ${isSelected ? 'text-neutral-300' : 'text-neutral-500'}`}>
                    ISO: {lang.code.toUpperCase()}
                  </div>
                </div>
              </div>

              {isAlreadyAdded ? (
                <Badge label="Added" variant="gray" />
              ) : isSelected ? (
                <Check className="h-4 w-4 text-white" />
              ) : null}
            </button>
          )
        })}
      </div>

      <div className="mt-6 flex items-center justify-end gap-2 pt-3 border-t border-neutral-100">
        <Button label="Cancel" variant="ghost" onClick={onClose} />
        <Button label="Add Variant" variant="primary" isDisabled={!canAdd} onClick={onAdd} />
      </div>
    </Dialog>
  )
}
