'use client'

import React from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'

interface SchedulePostModalProps {
  isOpen: boolean
  onClose: () => void
  scheduleDateTime: string
  setScheduleDateTime: (val: string) => void
  onConfirm: () => void
}

export default function SchedulePostModal({
  isOpen,
  onClose,
  scheduleDateTime,
  setScheduleDateTime,
  onConfirm,
}: SchedulePostModalProps) {
  if (!isOpen) return null

  return (
    <Dialog isOpen={isOpen} onOpenChange={(open) => !open && onClose()} purpose="form" width={384}>
      <DialogHeader
        title="Schedule Publication"
        subtitle="Select date and time to automatically publish this article variant."
        onOpenChange={onClose}
      />

      <div className="mt-4">
        <label className="block text-xs font-mono font-medium uppercase tracking-wider text-neutral-600 mb-1.5">
          Target Publish Date &amp; Time
        </label>
        <input
          type="datetime-local"
          value={scheduleDateTime}
          onChange={(e) => setScheduleDateTime(e.target.value)}
          className="w-full rounded-element border border-neutral-200 px-3 py-2 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900"
        />
      </div>

      <div className="mt-6 flex items-center justify-end gap-2 pt-3 border-t border-neutral-100">
        <Button label="Cancel" variant="ghost" onClick={onClose} />
        <Button label="Confirm Schedule" variant="primary" onClick={onConfirm} />
      </div>
    </Dialog>
  )
}
