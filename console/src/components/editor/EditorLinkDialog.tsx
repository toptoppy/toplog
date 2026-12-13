'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { TextInput } from '@astryxdesign/core/TextInput'
import { linkDestination } from './editor-actions'

export default function EditorLinkDialog({ href, needsText, thai, publicPostUrl, onSave, onRemove, onClose }: {
  href?: string
  needsText: boolean
  thai: boolean
  publicPostUrl?: string
  onSave: (url: string, text: string) => boolean
  onRemove: () => void
  onClose: () => void
}) {
  const errorId = useId()
  const urlInput = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState(href ?? '')
  const [text, setText] = useState('')
  const [field, setField] = useState<'url' | 'text'>()
  const [error, setError] = useState('')
  const title = href ? (thai ? 'แก้ไขลิงก์' : 'Edit link') : (thai ? 'เพิ่มลิงก์' : 'Add link')
  const destination = href && linkDestination(href)
  let openHref = destination
  if (destination && !/^[a-z][a-z\d+.-]*:/i.test(destination) && publicPostUrl) {
    try {
      openHref = new URL(destination, publicPostUrl).href
    } catch {
      openHref = null
    }
  }

  useEffect(() => {
    // The dialog needs to enter the browser's top layer before focusing its field.
    const frame = requestAnimationFrame(() => urlInput.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <Dialog isOpen onOpenChange={open => { if (!open) onClose() }} purpose="form" width={448}>
      <DialogHeader title={title} onOpenChange={onClose} />
      <form
        className="mt-4 space-y-4"
        noValidate
        onSubmit={event => {
          event.preventDefault()
          const validatedUrl = linkDestination(url)
          if (!validatedUrl) {
            setField('url')
            setError(thai ? 'ใส่ URL ที่ถูกต้อง เช่น https://example.com' : 'Enter a valid URL, such as https://example.com.')
          } else if (needsText && !text.trim()) {
            setField('text')
            setError(thai ? 'ใส่ข้อความที่ต้องการให้แสดง' : 'Enter the text to display.')
          } else if (!onSave(validatedUrl, text.trim())) {
            setField(undefined)
            setError(thai ? 'บันทึกลิงก์ในตำแหน่งนี้ไม่ได้' : 'Could not save the link at this position.')
          }
        }}
      >
        <TextInput
          ref={urlInput}
          hasAutoFocus
          label="URL"
          value={url}
          type="text"
          inputMode="url"
          placeholder="https://example.com"
          isRequired
          width="100%"
          status={field === 'url' ? { type: 'error' } : undefined}
          aria-describedby={field === 'url' ? errorId : undefined}
          onChange={value => { setUrl(value); setError(''); setField(undefined) }}
        />
        {needsText && (
          <TextInput
            label={thai ? 'ข้อความที่จะแสดง' : 'Text to display'}
            isRequired
            width="100%"
            value={text}
            status={field === 'text' ? { type: 'error' } : undefined}
            aria-describedby={field === 'text' ? errorId : undefined}
            onChange={value => { setText(value); setError(''); setField(undefined) }}
          />
        )}
        {error && <p id={errorId} role="alert" className="text-sm text-console-ink">{error}</p>}
        {href && (
          <div className="flex flex-wrap items-center gap-3">
            {openHref && (
              <a href={openHref} target="_blank" rel="noopener noreferrer" className="text-sm text-console-ink underline underline-offset-2">
                {thai ? 'เปิดลิงก์ในแท็บใหม่' : 'Open link in new tab'}
              </a>
            )}
            <Button label={thai ? 'นำลิงก์ออก' : 'Remove link'} variant="ghost" onClick={onRemove} />
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button label={thai ? 'ยกเลิก' : 'Cancel'} variant="ghost" onClick={onClose} />
          <Button label={thai ? 'บันทึกลิงก์' : 'Save link'} variant="primary" type="submit" />
        </div>
      </form>
    </Dialog>
  )
}
