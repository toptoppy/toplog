'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { TextInput } from '@astryxdesign/core/TextInput'

export default function ImageCaptionDialog({ initialCaption, initialAlt, thai, onSave, onClose }: {
  initialCaption: string
  initialAlt: string
  thai: boolean
  onSave: (caption: string, alt: string) => boolean
  onClose: () => void
}) {
  const [caption, setCaption] = useState(initialCaption)
  const [alt, setAlt] = useState(initialAlt)
  const [decorative, setDecorative] = useState(!initialAlt)
  const [error, setError] = useState('')
  const [invalidAlt, setInvalidAlt] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const altInput = useRef<HTMLInputElement>(null)
  const errorId = useId()
  const title = thai ? 'คำบรรยายใต้ภาพ' : 'Image caption'

  useEffect(() => {
    const frame = requestAnimationFrame(() => input.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <Dialog isOpen onOpenChange={open => { if (!open) onClose() }} purpose="form" width={448}>
      <DialogHeader title={title} onOpenChange={onClose} />
      <form className="mt-4 space-y-4" noValidate onSubmit={event => {
        event.preventDefault()
        if (!decorative && !alt.trim()) {
          setError(thai ? 'ใส่คำอธิบายรูป หรือระบุว่าเป็นรูปตกแต่ง' : 'Describe the image or mark it as decorative.')
          setInvalidAlt(true)
          altInput.current?.focus()
          return
        }
        if (!onSave(caption.trim(), decorative ? '' : alt.trim())) {
          setError(thai ? 'บันทึกคำบรรยายไม่ได้' : 'Could not save the image caption.')
          setInvalidAlt(false)
        }
      }}>
        <TextInput
          ref={input}
          hasAutoFocus
          width="100%"
          label={title}
          placeholder={thai ? 'เพิ่มรายละเอียดหรือเครดิตภาพ' : 'Add context or an image credit'}
          value={caption}
          onChange={value => { setCaption(value); setError(''); setInvalidAlt(false) }}
        />
        <TextInput
          ref={altInput}
          label={thai ? 'คำอธิบายรูป (alt text)' : 'Image description (alt text)'}
          width="100%"
          value={alt}
          isRequired={!decorative}
          isDisabled={decorative}
          status={invalidAlt ? { type: 'error' } : undefined}
          aria-invalid={invalidAlt ? true : undefined}
          aria-describedby={invalidAlt ? errorId : undefined}
          onChange={value => {
            setAlt(value)
            if (value.trim()) {
              setError('')
              setInvalidAlt(false)
            }
          }}
        />
        <label className="flex items-center gap-2 text-sm text-console-ink">
          <input type="checkbox" checked={decorative} onChange={event => {
            setDecorative(event.target.checked)
            setError('')
            setInvalidAlt(false)
          }} />
          {thai ? 'รูปตกแต่ง' : 'Decorative image'}
        </label>
        {error && <p id={errorId} role="alert" className="text-sm text-console-ink">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button label={thai ? 'ยกเลิก' : 'Cancel'} variant="ghost" onClick={onClose} />
          <Button label={thai ? 'บันทึกคำบรรยาย' : 'Save caption'} variant="primary" type="submit" />
        </div>
      </form>
    </Dialog>
  )
}
