'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { api } from '@/lib/api'
import type { MediaItem } from '@/lib/types'
import { Copy, Image, Link, Upload } from 'lucide-react'
import { Button } from '@astryxdesign/core/Button'
import { Drawer, DrawerHeader } from '@astryxdesign/core/Drawer'
import { IconButton } from '@astryxdesign/core/IconButton'
import { TextInput } from '@astryxdesign/core/TextInput'
import { imageDestination } from './editor-actions'
import { isImageFile, uploadEditorImage } from './image-upload'

interface MediaVaultDrawerProps {
  isOpen: boolean
  onClose: () => void
  blogId?: number
  thai?: boolean
  onInsertImage: (url: string, alt: string, caption?: string) => boolean | void
}

type Choice =
  | { type: 'asset'; item: MediaItem }
  | { type: 'file'; file: File }
  | { type: 'url' }

export default function MediaVaultDrawer({ isOpen, ...props }: MediaVaultDrawerProps) {
  if (!isOpen) return null
  return <ImagePicker {...props} />
}

function ImagePicker({ onClose, blogId, thai, onInsertImage }: Omit<MediaVaultDrawerProps, 'isOpen'>) {
  const [items, setItems] = useState<MediaItem[]>([])
  const [loading, setLoading] = useState(Boolean(blogId))
  const [loadFailed, setLoadFailed] = useState(false)
  const [reload, setReload] = useState(0)
  const [query, setQuery] = useState('')
  const [choice, setChoice] = useState<Choice>()
  const [url, setUrl] = useState('')
  const [alt, setAlt] = useState('')
  const [caption, setCaption] = useState('')
  const [decorative, setDecorative] = useState(false)
  const [error, setError] = useState('')
  const [invalid, setInvalid] = useState<'url' | 'alt'>()
  const [uploading, setUploading] = useState(false)
  const [copied, setCopied] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const urlInput = useRef<HTMLInputElement>(null)
  const altInput = useRef<HTMLInputElement>(null)
  const alive = useRef(false)
  const submitting = useRef(false)
  const uploadedUrl = useRef<string>(undefined)
  const selectedAsset = useRef<HTMLElement | null>(null)
  const errorId = useId()

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  useEffect(() => {
    if (!blogId) return
    const frame = requestAnimationFrame(() => search.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [blogId])

  useEffect(() => {
    if (!blogId) return
    let current = true
    setLoading(true)
    setLoadFailed(false)
    api.media.list(blogId).then(
      data => { if (current) setItems(data.filter(item => isImageFile(item.filename, item.contentType))) },
      () => { if (current) setLoadFailed(true) },
    ).finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [blogId, reload])

  useEffect(() => {
    if (choice) (choice.type === 'url' ? urlInput : altInput).current?.focus()
  }, [choice])

  const choose = (next: Choice) => {
    if (submitting.current) return
    setChoice(next)
    setUrl('')
    setAlt('')
    setCaption('')
    setDecorative(false)
    setError('')
    setInvalid(undefined)
    uploadedUrl.current = undefined
  }

  const chooseFile = (file?: File) => {
    if (!file) return
    if (!isImageFile(file.name, file.type)) {
      setError(thai ? 'เลือกไฟล์รูปภาพ' : 'Choose an image file.')
      return
    }
    choose({ type: 'file', file })
  }

  const submit = async () => {
    if (!choice || submitting.current) return
    const destination = choice.type === 'url' ? imageDestination(url) : undefined
    if (choice.type === 'url' && !destination) {
      setInvalid('url')
      setError(thai ? 'ใส่ URL รูปที่ขึ้นต้นด้วย https:// หรือ http://' : 'Enter an image URL beginning with https:// or http://.')
      urlInput.current?.focus()
      return
    }
    if (!decorative && !alt.trim()) {
      setInvalid('alt')
      setError(thai ? 'ใส่คำอธิบายรูป หรือระบุว่าเป็นรูปตกแต่ง' : 'Describe the image or mark it as decorative.')
      altInput.current?.focus()
      return
    }

    submitting.current = true
    setError('')
    setInvalid(undefined)
    try {
      let src = destination
      if (choice.type === 'asset') src = choice.item.url
      if (choice.type === 'file') {
        setUploading(true)
        uploadedUrl.current ??= await uploadEditorImage(choice.file, blogId)
        src = uploadedUrl.current
      }
      if (!alive.current || !src) return
      const description = decorative ? '' : alt.trim()
      const imageCaption = caption.trim()
      const inserted = imageCaption ? onInsertImage(src, description, imageCaption) : onInsertImage(src, description)
      if (inserted === false) {
        setError(thai ? 'แทรกรูปที่ตำแหน่งเดิมไม่ได้' : 'Could not insert the image at the original position.')
      } else {
        onClose()
      }
    } catch (error) {
      if (alive.current) setError(error instanceof Error ? error.message : 'Could not upload the image. Try again.')
    } finally {
      submitting.current = false
      if (alive.current) setUploading(false)
    }
  }

  const matching = items.filter(item => item.filename.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <Drawer isOpen onOpenChange={open => { if (!open) onClose() }} label={thai ? 'แทรกรูป' : 'Insert image'} side="end" width={448}>
      <DrawerHeader title={thai ? 'แทรกรูป' : 'Insert image'} subtitle={blogId ? 'Media Vault' : undefined} onOpenChange={onClose} />
      <input
        type="file"
        ref={fileInput}
        accept="image/*"
        hidden
        onChange={event => {
          chooseFile(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      {choice ? (
        <form className="space-y-4" noValidate onSubmit={event => { event.preventDefault(); void submit() }}>
          {choice.type === 'url' ? (
            <TextInput
              ref={urlInput}
              label={thai ? 'URL รูป' : 'Image URL'}
              value={url}
              inputMode="url"
              isRequired
              width="100%"
              placeholder="https://example.com/image.jpg"
              status={invalid === 'url' ? { type: 'error' } : undefined}
              aria-describedby={invalid === 'url' ? errorId : undefined}
              onChange={value => { setUrl(value); setError(''); setInvalid(undefined) }}
            />
          ) : (
            <p className="break-all text-sm text-console-muted">{choice.type === 'asset' ? choice.item.filename : choice.file.name}</p>
          )}
          <TextInput
            ref={altInput}
            label={thai ? 'คำอธิบายรูป (alt text)' : 'Image description (alt text)'}
            value={alt}
            isRequired={!decorative}
            isDisabled={decorative || uploading}
            width="100%"
            status={invalid === 'alt' ? { type: 'error' } : undefined}
            aria-describedby={invalid === 'alt' ? errorId : undefined}
            onChange={value => { setAlt(value); setError(''); setInvalid(undefined) }}
          />
          <label className="flex items-center gap-2 text-sm text-console-ink">
            <input type="checkbox" checked={decorative} disabled={uploading} onChange={event => {
              setDecorative(event.target.checked)
              setError('')
              setInvalid(undefined)
            }} />
            {thai ? 'รูปตกแต่ง' : 'Decorative image'}
          </label>
          <TextInput
            label={thai ? 'คำบรรยายใต้ภาพ (ไม่บังคับ)' : 'Caption (optional)'}
            placeholder={thai ? 'เพิ่มรายละเอียดหรือเครดิตภาพ' : 'Add context or an image credit'}
            width="100%"
            value={caption}
            isDisabled={uploading}
            onChange={setCaption}
          />
          {error && <p id={errorId} role="alert" className="text-sm text-console-ink">{error}</p>}
          {uploading && <p role="status" className="text-sm text-console-muted">{thai ? 'กำลังอัปโหลด…' : 'Uploading image…'}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button label={thai ? 'เลือกใหม่' : 'Choose another'} variant="ghost" isDisabled={uploading} onClick={() => {
              setChoice(undefined)
              setError('')
              requestAnimationFrame(() => (selectedAsset.current?.isConnected ? selectedAsset.current : search.current)?.focus())
            }} />
            <Button label={thai ? 'แทรกรูป' : 'Insert image'} variant="primary" type="submit" isDisabled={uploading} />
          </div>
        </form>
      ) : (
        <div
          className="min-h-0 space-y-4 overflow-y-auto p-1"
          onDragOver={event => event.preventDefault()}
          onDrop={event => { event.preventDefault(); chooseFile(event.dataTransfer.files[0]) }}
        >
          {blogId && (
            <TextInput
              ref={search}
              type="search"
              label={thai ? 'ค้นรูปใน Media Vault' : 'Search images in Media Vault'}
              placeholder={thai ? 'ค้นจากชื่อไฟล์…' : 'Search by filename…'}
              value={query}
              onChange={setQuery}
              hasAutoFocus
              width="100%"
            />
          )}
          <div className="flex flex-wrap gap-2">
            <Button label={thai ? 'อัปโหลด' : 'Upload'} variant="secondary" icon={<Upload size={16} aria-hidden="true" />} onClick={() => {
              selectedAsset.current = document.activeElement as HTMLElement
              fileInput.current?.click()
            }} />
            <Button label={thai ? 'ใช้ URL' : 'Use URL'} variant="ghost" icon={<Link size={16} aria-hidden="true" />} onClick={() => {
              selectedAsset.current = document.activeElement as HTMLElement
              choose({ type: 'url' })
            }} />
          </div>
          {error && <p role="alert" className="text-sm text-console-ink">{error}</p>}
          {blogId && (
            <section aria-label={thai ? 'รูปในคลัง' : 'Library images'} aria-busy={loading}>
              {loading ? (
                <p role="status" className="text-sm text-console-muted">{thai ? 'กำลังโหลดรูป…' : 'Loading images…'}</p>
              ) : loadFailed ? (
                <div className="space-y-2">
                  <p role="alert" className="text-sm text-console-ink">{thai ? 'โหลดรูปในคลังไม่ได้' : 'Could not load the image library.'}</p>
                  <Button label={thai ? 'ลองอีกครั้ง' : 'Retry'} variant="secondary" size="sm" onClick={() => setReload(value => value + 1)} />
                </div>
              ) : matching.length === 0 ? (
                <p role="status" className="flex items-start gap-2 text-sm text-console-muted">
                  <Image size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  {query.trim()
                    ? (thai ? 'ไม่พบรูปที่ตรงกับคำค้น' : 'No images match your search.')
                    : (thai ? 'คลังยังไม่มีรูป อัปโหลดรูปเพื่อเริ่มใช้งาน' : 'No images in the library yet. Upload an image to get started.')}
                </p>
              ) : (
                <>
                  <h3 className="mb-2 text-sm font-medium text-console-ink">
                    {query.trim() ? (thai ? 'ผลการค้นหา' : 'Search results') : (thai ? 'รูปล่าสุด' : 'Recent images')}
                  </h3>
                  <ul className="grid grid-cols-2 gap-3">
                    {matching.map(item => (
                      <li key={item.filename} className="min-w-0 overflow-hidden rounded-element border border-console-line">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.url} alt="" loading="lazy" className="aspect-[4/3] w-full bg-console-paper object-cover" />
                        <p className="break-all px-2 pt-2 text-sm text-console-ink">{item.filename}</p>
                        <div className="flex flex-wrap gap-1 p-2">
                          <Button label={thai ? 'เลือกรูป' : 'Select'} aria-label={`${thai ? 'เลือก' : 'Select'} ${item.filename}`} size="sm" variant="secondary" onClick={() => {
                            selectedAsset.current = document.activeElement as HTMLElement
                            choose({ type: 'asset', item })
                          }} />
                          <IconButton label={thai ? 'คัดลอก Markdown' : 'Copy Markdown'} variant="ghost" size="sm" icon={<Copy size={16} aria-hidden="true" />} onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(`![${item.filename}](${item.url})`)
                              if (alive.current) setCopied(item.filename)
                            } catch {
                              if (alive.current) setError(thai ? 'คัดลอกไม่ได้' : 'Could not copy the image Markdown.')
                            }
                          }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                  <p role="status" className="sr-only">{copied && `${thai ? 'คัดลอกแล้ว' : 'Copied'} ${copied}`}</p>
                </>
              )}
            </section>
          )}
        </div>
      )}
    </Drawer>
  )
}
