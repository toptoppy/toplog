'use client'

import React from 'react'
import { Mail } from 'lucide-react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { TextInput } from '@astryxdesign/core/TextInput'

interface SendNewsletterModalProps {
  isOpen: boolean
  onClose: () => void
  activeLang: string
  title: string
  newsletterSubject: string
  setNewsletterSubject: (subject: string) => void
  sendingNewsletter: boolean
  onSend: () => void
}

export default function SendNewsletterModal({
  isOpen,
  onClose,
  activeLang,
  title,
  newsletterSubject,
  setNewsletterSubject,
  sendingNewsletter,
  onSend,
}: SendNewsletterModalProps) {
  if (!isOpen) return null

  const canSend = !sendingNewsletter && Boolean(newsletterSubject.trim())

  return (
    <Dialog isOpen={isOpen} onOpenChange={(open) => !open && onClose()} purpose="form" width={448}>
      <DialogHeader
        title="Dispatch Newsletter"
        subtitle="Broadcast this post to your active subscribers."
        onOpenChange={onClose}
        startContent={
          <div className="rounded-inner bg-neutral-100 p-2 text-neutral-900 shadow-astryx-low">
            <Mail className="h-5 w-5" />
          </div>
        }
      />

      <div className="mt-4 space-y-4">
        <TextInput
          type="text"
          label="Email Subject"
          value={newsletterSubject}
          onChange={(value) => setNewsletterSubject(value)}
          placeholder="Subject line for email..."
          isRequired
          htmlName="newsletterSubject"
        />

        <div className="rounded-element bg-neutral-50 border border-neutral-200 p-3.5 text-xs text-neutral-600 space-y-1">
          <span className="font-semibold text-neutral-800">Campaign details:</span>
          <p>• Language Variant: <strong>{activeLang.toUpperCase()}</strong></p>
          <p>• Title: <strong>{title}</strong></p>
          <p>• Readers will receive a link to read the full story on your blog.</p>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-end gap-2 pt-3 border-t border-neutral-100">
        <Button label="Cancel" variant="ghost" isDisabled={sendingNewsletter} onClick={onClose} />
        <Button
          label={sendingNewsletter ? 'Dispatching...' : 'Dispatch Campaign Now'}
          variant="primary"
          icon={<Mail className="h-3.5 w-3.5" />}
          isDisabled={!canSend}
          onClick={onSend}
        />
      </div>
    </Dialog>
  )
}
