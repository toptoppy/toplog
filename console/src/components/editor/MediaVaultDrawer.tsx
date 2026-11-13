'use client'

import React, { useState, useEffect, useRef } from 'react'
import { api } from '@/lib/api'
import { MediaItem } from '@/lib/types'
import {
  Upload,
  Search,
  Image as ImageIcon,
  Check,
  Copy,
  Plus,
  RefreshCw,
  FolderOpen,
} from 'lucide-react'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Drawer, DrawerHeader } from '@astryxdesign/core/Drawer'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Spinner } from '@astryxdesign/core/Spinner'
import { TextInput } from '@astryxdesign/core/TextInput'

interface MediaVaultDrawerProps {
  isOpen: boolean
  onClose: () => void
  blogId?: number
  onInsertImage: (url: string, alt: string) => void
}

function formatBytes(bytes: number, decimals = 1) {
  if (bytes === 0) return '0 B'
  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`
}

function isImage(filename: string) {
  const ext = filename.substring(filename.lastIndexOf('.')).toLowerCase()
  return ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.ico', '.avif'].includes(ext)
}

export default function MediaVaultDrawer({
  isOpen,
  onClose,
  blogId,
  onInsertImage,
}: MediaVaultDrawerProps) {
  const [items, setItems] = useState<MediaItem[]>([])
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadMedia = async () => {
    if (!blogId) return
    setLoading(true)
    setError('')
    try {
      const data = await api.media.list(blogId)
      setItems(data.filter((item) => isImage(item.filename)))
    } catch (err: any) {
      setError(err.message || 'Failed to load media items')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isOpen && blogId) {
      loadMedia()
    }
  }, [isOpen, blogId])

  const handleUploadFile = async (file: File) => {
    if (!blogId) return
    setUploading(true)
    setError('')
    try {
      const uploaded = await api.media.upload(blogId, file)
      // Auto-insert newly uploaded file into post!
      onInsertImage(uploaded.url, file.name)
      await loadMedia()
      onClose()
    } catch (err: any) {
      setError(err.message || 'Image upload failed')
    } finally {
      setUploading(false)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      handleUploadFile(file)
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) {
      handleUploadFile(file)
    }
  }

  const copyMarkdown = (item: MediaItem) => {
    const md = `![${item.filename}](${item.url})`
    navigator.clipboard.writeText(md)
    setCopiedId(item.filename)
    setTimeout(() => setCopiedId(null), 2000)
  }

  const filteredItems = items.filter((item) =>
    item.filename.toLowerCase().includes(searchQuery.toLowerCase().trim())
  )

  if (!isOpen) return null

  return (
    <Drawer
      isOpen={isOpen}
      onOpenChange={(open) => !open && onClose()}
      label="Media Vault"
      side="end"
      width={448}
    >
      <DrawerHeader
        title="Media Vault"
        subtitle={`${items.length} assets in library`}
        onOpenChange={onClose}
        startContent={
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-800">
            <FolderOpen className="h-4 w-4" />
          </div>
        }
        endContent={
          <IconButton
            label="Refresh Vault"
            variant="secondary"
            size="sm"
            isDisabled={loading}
            icon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
            onClick={loadMedia}
          />
        }
      />

      {/* Quick Dropzone & Upload Banner */}
      <div className="px-1 pb-4">
        <input
          type="file"
          ref={fileInputRef}
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`flex flex-col items-center justify-center rounded-element border-2 border-dashed p-4 text-center cursor-pointer transition ${
            isDragging
              ? 'border-blue-500 bg-blue-50/60'
              : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50'
          }`}
        >
          {uploading ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-600">
              <Spinner size="sm" aria-label="Uploading to vault" />
              <span>Uploading to Vault...</span>
            </div>
          ) : (
            <>
              <Upload className="h-5 w-5 text-zinc-400 mb-1" />
              <span className="text-xs font-semibold text-zinc-700">
                Click to upload or drag & drop
              </span>
              <span className="text-[10px] text-zinc-400 font-mono mt-0.5">
                PNG, JPG, WebP, GIF, SVG
              </span>
            </>
          )}
        </div>
      </div>

      {/* Search Box */}
      <div className="px-1 pb-2">
        <TextInput
          type="search"
          isLabelHidden
          label="Search assets"
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search assets by filename..."
          htmlName="mediaVaultSearch"
        />
      </div>

      {error && (
        <Banner
          status="error"
          title={error}
          container="section"
        />
      )}

      {/* Asset Grid List */}
      <div className="flex-1 overflow-y-auto py-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-48 gap-2 text-zinc-400 text-xs">
            <Spinner size="md" aria-label="Loading media vault" />
            <span>Loading media vault...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-center p-6 text-zinc-400 text-xs">
            <ImageIcon className="h-8 w-8 stroke-1 text-zinc-300 mb-2" />
            <p className="font-semibold text-zinc-600">No assets found</p>
            <p className="text-[11px] text-zinc-400 mt-1">
              Upload an image above to get started
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {filteredItems.map((item) => {
              const isCopied = copiedId === item.filename
              return (
                <div
                  key={item.filename}
                  className="group relative flex flex-col rounded-element border border-zinc-200 bg-white overflow-hidden shadow-astryx-low hover:border-zinc-300 hover:shadow-astryx-mid transition"
                >
                  {/* Image Thumbnail */}
                  <div className="relative aspect-4/3 w-full bg-zinc-100 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.url}
                      alt={item.filename}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      loading="lazy"
                    />

                    {/* Hover Overlay Actions */}
                    <div className="absolute inset-0 bg-zinc-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 p-2">
                      <Button
                        label="Insert"
                        size="sm"
                        icon={<Plus className="h-3 w-3" />}
                        onClick={() => {
                          onInsertImage(item.url, item.filename)
                          onClose()
                        }}
                      />
                      <IconButton
                        label="Copy Markdown tag"
                        size="sm"
                        icon={
                          isCopied ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )
                        }
                        onClick={() => copyMarkdown(item)}
                      />
                    </div>
                  </div>

                  {/* File Info */}
                  <div className="p-2.5">
                    <p className="text-xs font-medium text-zinc-800 truncate" title={item.filename}>
                      {item.filename}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-zinc-400 font-mono mt-0.5">
                      <span>{formatBytes(item.sizeBytes)}</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </Drawer>
  )
}
