'use client'

import React, { useRef, useState, useEffect } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import { getMarkRange, type Editor } from '@tiptap/core'
import { closeHistory } from '@tiptap/pm/history'
import { TextSelection, type Selection } from '@tiptap/pm/state'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import MediaVaultDrawer from './MediaVaultDrawer'
import EditorInsertMenu from './EditorInsertMenu'
import EditorLinkDialog from './EditorLinkDialog'
import ArticleBlockControls from './ArticleBlockControls'
import ArticlePreview from './ArticlePreview'
import ImageCaptionDialog from './ImageCaptionDialog'
import { articleBlocks } from './article-blocks'
import { prepareArticleHtml } from './article-html'
import {
  insertImage, runBlockCommand, selectedArticleImage, setImageAlignment, setImageCaption, trackSelection,
  type getSlashQuery, type InsertCommand,
} from './editor-actions'
import { isImageFile, uploadEditorImage } from './image-upload'
import {
  Bold,
  Italic,
  Strikethrough,
  Code,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Undo,
  Redo,
  Link as LinkIcon,
  Loader2,
  Maximize2,
  Minimize2,
  Eye,
  Edit3,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Trash2,
  Target,
  Check,
  Compass,
} from 'lucide-react'
import { Button } from '@astryxdesign/core/Button'
import { IconButton } from '@astryxdesign/core/IconButton'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Spinner } from '@astryxdesign/core/Spinner'
import { ToggleButton } from '@astryxdesign/core/ToggleButton'

import { countCharacters, isThaiLanguage, writingMetricsLabel } from '@/lib/thai-publishing'

interface TipTapEditorProps {
  content: string
  onChange: (html: string, json: string) => void
  placeholder?: string
  embedded?: boolean
  blogId?: number
  languageCode?: string
  publicPostUrl?: string
  writingLayout?: boolean
  mode?: 'edit' | 'preview'
  onModeChange?: (mode: 'edit' | 'preview') => void
  onUseImageAsCover?: (url: string) => void
  featuredImageUrl?: string | null
  previewTitle?: string
  previewSubtitle?: string | null
  previewSlug?: string
  previewPostId?: number
  previewIsFeatured?: boolean
  previewIsPage?: boolean
  previewCanonicalUrl?: string | null
  previewPublishedAt?: string | null
  previewTagIds?: number[]
  onWordCountChange?: (words: number, minutes: number) => void
  previewDescription?: string
  onInitialContent?: (html: string, json: string) => void
  preserveSourceMarkup?: boolean
}

export default function TipTapEditor({
  content,
  onChange,
  placeholder = 'Write your story...',
  embedded = false,
  blogId,
  languageCode = 'en',
  publicPostUrl,
  writingLayout = false,
  mode,
  onModeChange,
  onUseImageAsCover,
  featuredImageUrl,
  previewTitle = '',
  previewSubtitle = '',
  previewSlug = '',
  previewPostId,
  previewIsFeatured,
  previewIsPage,
  previewCanonicalUrl,
  previewPublishedAt,
  previewTagIds,
  onWordCountChange,
  previewDescription,
  onInitialContent,
  preserveSourceMarkup = false,
}: TipTapEditorProps) {
  const [uploadingImage, setUploadingImage] = useState(false)
  const [imageUploadError, setImageUploadError] = useState('')
  const [showVaultDrawer, setShowVaultDrawer] = useState(false)
  const [linkForm, setLinkForm] = useState<{ href?: string; attrs?: Record<string, unknown>; needsText: boolean } | null>(null)
  const [imageCaption, setCaption] = useState<{ caption: string; alt: string } | null>(null)
  const [isZenMode, setIsZenMode] = useState(false)
  const [localMode, setLocalMode] = useState<'edit' | 'preview'>('edit')
  const activeTab = mode ?? localMode
  const setActiveTab = onModeChange ?? setLocalMode
  const [wordCount, setWordCount] = useState(0)
  const [readingMinutes, setReadingMinutes] = useState(1)
  const [characterCount, setCharacterCount] = useState(0)
  const thai = isThaiLanguage(languageCode)
  const metricsLabel = writingMetricsLabel(
    languageCode,
    { words: wordCount, minutes: readingMinutes, characters: characterCount },
    true,
  )

  // Word Count Goal State
  const [wordGoal, setWordGoal] = useState<number>(0)
  const [customGoalInput, setCustomGoalInput] = useState('')
  const [showGoalMenu, setShowGoalMenu] = useState(false)
  const goalMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try {
      const savedGoal = localStorage.getItem('toplog_word_goal')
      if (savedGoal) {
        setWordGoal(Number(savedGoal) || 0)
      }
    } catch {}
  }, [])

  const setAndSaveGoal = (target: number) => {
    setWordGoal(target)
    try {
      if (target > 0) {
        localStorage.setItem('toplog_word_goal', String(target))
      } else {
        localStorage.removeItem('toplog_word_goal')
      }
    } catch {}
    setShowGoalMenu(false)
  }

  const percent = wordGoal > 0 ? Math.min(100, Math.round((wordCount / wordGoal) * 100)) : 0
  const isGoalReached = wordGoal > 0 && wordCount >= wordGoal

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (goalMenuRef.current && !goalMenuRef.current.contains(e.target as Node)) {
        setShowGoalMenu(false)
      }
    }
    if (showGoalMenu) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showGoalMenu])

  // Document Outline / TOC State
  const [showOutlineMenu, setShowOutlineMenu] = useState(false)
  const outlineMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (outlineMenuRef.current && !outlineMenuRef.current.contains(e.target as Node)) {
        setShowOutlineMenu(false)
      }
    }
    if (showOutlineMenu) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showOutlineMenu])

  const getHeadings = () => {
    if (!editor) return []
    const headings: { level: number; text: string; pos: number }[] = []
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'heading') {
        headings.push({
          level: node.attrs.level,
          text: node.textContent.trim() || 'Untitled Section',
          pos,
        })
      }
    })
    return headings
  }

  // Floating Bubble Menu State
  const [bubblePos, setBubblePos] = useState<{ top: number; left: number } | null>(null)
  const [isTextSelected, setIsTextSelected] = useState(false)
  const [isImageSelected, setIsImageSelected] = useState(false)

  const editorRef = useRef<Editor | null>(null)
  const initialContentReportedEditor = useRef<Editor | null>(null)
  const overlayTarget = useRef<ReturnType<typeof trackSelection> | null>(null)
  const slashText = useRef<string | undefined>(undefined)
  const pendingUpload = useRef<{ target: ReturnType<typeof trackSelection>; file: File; busy: boolean } | null>(null)

  const uploadAndInsertImage = async () => {
    const upload = pendingUpload.current
    const currentEditor = editorRef.current
    if (!upload || upload.busy || !currentEditor) return
    upload.busy = true
    setUploadingImage(true)
    setImageUploadError('')
    try {
      const url = await uploadEditorImage(upload.file, blogId)
      if (editorRef.current !== currentEditor || currentEditor.isDestroyed) return
      const target = upload.target.resolve()
      const preserve = !currentEditor.view.hasFocus() || !currentEditor.state.selection.eq(target)
      if (!insertImage(currentEditor, target, url, upload.file.name, undefined, preserve)) {
        throw new Error('Could not insert the image at the original position.')
      }
      upload.target.dispose()
      pendingUpload.current = null
    } catch (error) {
      if (editorRef.current === currentEditor) setImageUploadError(error instanceof Error ? error.message : 'Image upload failed.')
    } finally {
      upload.busy = false
      if (editorRef.current === currentEditor) setUploadingImage(false)
    }
  }

  const startImageUpload = (file: File, selection?: Selection) => {
    const currentEditor = editorRef.current
    if (!currentEditor || pendingUpload.current?.busy) return
    pendingUpload.current?.target.dispose()
    pendingUpload.current = { target: trackSelection(currentEditor, selection), file, busy: false }
    void uploadAndInsertImage()
  }

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: false,
        codeBlock: false,
        heading: {
          levels: [1, 2, 3],
        },
      }),
      Image.configure({
        inline: true,
        allowBase64: true,
      }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: preserveSourceMarkup
          ? { class: null, target: null, rel: null }
          : { class: 'text-blue-600 underline' },
      }),
      Placeholder.configure({
        placeholder,
      }),
      ...articleBlocks,
    ],
    content: content || '<p></p>',
    immediatelyRender: false,
    editorProps: {
      attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': thai ? 'เนื้อหาบทความ' : 'Post body' },
      handlePaste: (view, event) => {
        const items = Array.from(event.clipboardData?.items || [])
        for (const item of items) {
          if (item.type.indexOf('image') === 0) {
            const file = item.getAsFile()
            if (file) {
              event.preventDefault()
              startImageUpload(file)
              return true
            }
          }
        }
        return false
      },
      handleDrop: (view, event, slice, moved) => {
        if (!moved && event.dataTransfer?.files?.length) {
          const file = event.dataTransfer.files[0]
          if (isImageFile(file.name, file.type)) {
            event.preventDefault()
            const drop = view.posAtCoords({ left: event.clientX, top: event.clientY })
            startImageUpload(file, drop ? TextSelection.near(view.state.doc.resolve(drop.pos)) : undefined)
            return true
          }
        }
        return false
      },
    },
    onUpdate: ({ editor }) => {
      const rawHtml = editor.getHTML()
      const json = JSON.stringify(editor.getJSON())
      onChange(rawHtml, json)

      const text = editor.getText()
      const words = text.trim() ? text.trim().split(/\s+/).length : 0
      const minutes = Math.max(1, Math.ceil(words / 200))
      setWordCount(words)
      setReadingMinutes(minutes)
      setCharacterCount(countCharacters(text))
      onWordCountChange?.(words, minutes)
    },
  })

  useEffect(() => {
    editorRef.current = editor
    return () => {
      editorRef.current = null
      overlayTarget.current?.dispose()
      overlayTarget.current = null
      pendingUpload.current?.target.dispose()
      pendingUpload.current = null
    }
  }, [editor])

  useEffect(() => {
    if (!editor || !onInitialContent || initialContentReportedEditor.current === editor) return
    initialContentReportedEditor.current = editor
    onInitialContent(
      editor.getHTML(),
      JSON.stringify(editor.getJSON()),
    )
  }, [editor, onInitialContent, preserveSourceMarkup])

  useEffect(() => {
    if (editor) {
      const text = editor.getText()
      const words = text.trim() ? text.trim().split(/\s+/).length : 0
      const minutes = Math.max(1, Math.ceil(words / 200))
      setWordCount(words)
      setReadingMinutes(minutes)
      setCharacterCount(countCharacters(text))
      onWordCountChange?.(words, minutes)
    }
  }, [editor, onWordCountChange])

  // Track selection for the floating bubble menu
  useEffect(() => {
    if (!editor) return

    const updateBubble = () => {
      const { from, to, empty } = editor.state.selection
      const hasImageActive = Boolean(selectedArticleImage(editor))

      if (!editor.view.hasFocus() || editor.view.composing || (empty && !hasImageActive)) {
        setIsTextSelected(false)
        setIsImageSelected(false)
        setBubblePos(null)
        return
      }

      const { view } = editor
      const start = view.coordsAtPos(from)
      const end = view.coordsAtPos(to)

      // Center the menu above selection
      const left = Math.min(window.innerWidth - 120, Math.max(120, (start.left + end.right) / 2))
      const top = Math.max(72, Math.min(start.top, end.top) - 10)

      setBubblePos({ top, left })
      setIsTextSelected(!hasImageActive && !empty)
      setIsImageSelected(hasImageActive)
    }

    editor.on('selectionUpdate', updateBubble)
    editor.on('focus', updateBubble)
    editor.on('blur', updateBubble)
    window.addEventListener('resize', updateBubble)
    window.addEventListener('scroll', updateBubble, true)

    return () => {
      editor.off('selectionUpdate', updateBubble)
      editor.off('focus', updateBubble)
      editor.off('blur', updateBubble)
      window.removeEventListener('resize', updateBubble)
      window.removeEventListener('scroll', updateBubble, true)
    }
  }, [editor])

  // Zen Mode Keyboard Shortcuts: Esc to exit, Cmd+Shift+F to toggle
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.isComposing || e.keyCode === 229 || document.querySelector('dialog[open]')) return
      if (e.key === 'Escape' && isZenMode) {
        setIsZenMode(false)
      } else if (!e.defaultPrevented && (e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setIsZenMode((prev) => !prev)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isZenMode])

  if (!editor) {
    return (
      <div className="flex h-64 items-center justify-center border border-zinc-200 rounded-element bg-white">
        <Spinner size="md" aria-label="Loading editor" />
      </div>
    )
  }

  const closeOverlay = () => {
    overlayTarget.current?.dispose()
    overlayTarget.current = null
    slashText.current = undefined
    setLinkForm(null)
    setShowVaultDrawer(false)
    setCaption(null)
    requestAnimationFrame(() => {
      if (!editor.isDestroyed && !overlayTarget.current) editor.view.focus()
    })
  }

  const openLink = (clicked?: HTMLAnchorElement) => {
    if (overlayTarget.current || activeTab !== 'edit') return
    const { doc, selection, schema } = editor.state
    const position = clicked ? doc.resolve(editor.view.posAtDOM(clicked, 0)) : selection.$from
    const type = schema.marks.link
    const href = clicked?.getAttribute('href')
    const range = getMarkRange(position, type, href ? { href } : undefined)
    const insideLink = range && selection.from >= range.from && selection.to <= range.to
    const target = range && (clicked || insideLink)
      ? TextSelection.create(doc, range.from, range.to)
      : selection
    const attrs = range && (clicked || insideLink)
      ? doc.resolve(range.from).nodeAfter?.marks.find(mark => mark.type === type)?.attrs
      : undefined
    overlayTarget.current = trackSelection(editor, target)
    setLinkForm({ href: attrs?.href || undefined, attrs, needsText: target.empty })
  }

  const saveLink = (href: string, text: string) => {
    const target = overlayTarget.current?.resolve()
    if (!target || !linkForm) return false
    const chain = editor.chain().command(({ tr }) => {
      closeHistory(tr)
      tr.setSelection(target)
      return true
    })
    const attrs = { ...linkForm.attrs, href }
    if (linkForm.needsText) {
      chain.insertContent({ type: 'text', text, marks: [{ type: 'link', attrs }] })
    } else {
      if (target.empty) return false
      chain.setLink(attrs)
      chain.setTextSelection(target.to)
    }
    const saved = chain.run()
    if (saved) closeOverlay()
    return saved
  }

  const removeLink = () => {
    const target = overlayTarget.current?.resolve()
    if (target && !target.empty) {
      editor.chain().command(({ tr }) => {
        closeHistory(tr)
        tr.setSelection(target)
        return true
      }).unsetLink().setTextSelection(target.to).run()
    }
    closeOverlay()
  }

  const chooseInsertCommand = (id: InsertCommand['id'], slash?: NonNullable<ReturnType<typeof getSlashQuery>>) => {
    if (id !== 'image') {
      runBlockCommand(editor, id, slash)
      return
    }
    if (overlayTarget.current) return
    const selection = slash ? TextSelection.create(editor.state.doc, slash.from, slash.to) : editor.state.selection
    overlayTarget.current = trackSelection(editor, selection)
    slashText.current = slash ? `/${slash.query}` : undefined
    setShowVaultDrawer(true)
  }

  const openImageCaption = () => {
    const image = selectedArticleImage(editor)
    if (!image || overlayTarget.current) return
    overlayTarget.current = trackSelection(editor)
    setCaption({ caption: String(image.attrs.caption ?? ''), alt: String(image.attrs.alt ?? '') })
  }

  // Floating Selection Bubble Menu (dark floating overlay, custom by design)
  const floatingBubbleMenu =
    bubblePos && activeTab === 'edit' ? (
      isImageSelected ? (
        <div
          data-bubble-menu
          style={{
            position: 'fixed',
            top: `${bubblePos.top}px`,
            left: `${bubblePos.left}px`,
            transform: 'translate(-50%, -100%)',
          }}
          className="z-50 flex items-center gap-0.5 rounded-xl border border-zinc-700/80 bg-zinc-900/95 p-1 text-white shadow-2xl backdrop-blur-md animate-in fade-in zoom-in-95 duration-150 select-none"
        >
          {selectedArticleImage(editor) && <>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault()
              setImageAlignment(editor, editor.state.selection, 'left')
            }}
            className="rounded p-1.5 hover:bg-zinc-800 transition text-zinc-300 hover:text-white"
            title="Align Left"
            aria-label="Align Left"
          >
            <AlignLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault()
              setImageAlignment(editor, editor.state.selection, 'center')
            }}
            className="rounded p-1.5 hover:bg-zinc-800 transition text-zinc-300 hover:text-white"
            title="Align Center"
            aria-label="Align Center"
          >
            <AlignCenter className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault()
              setImageAlignment(editor, editor.state.selection, 'right')
            }}
            className="rounded p-1.5 hover:bg-zinc-800 transition text-zinc-300 hover:text-white"
            title="Align Right"
            aria-label="Align Right"
          >
            <AlignRight className="h-3.5 w-3.5" />
          </button>
          <div className="h-3.5 w-px bg-zinc-700 mx-0.5" />
          </>}
          <button type="button" onMouseDown={event => event.preventDefault()} onClick={openImageCaption}
            className="rounded px-2 py-2 text-sm text-zinc-200 transition hover:bg-zinc-800 hover:text-white">
            {thai ? 'รายละเอียดรูป' : 'Image details'}
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault()
              editor.chain().focus().deleteSelection().run()
            }}
            className="rounded p-1.5 hover:bg-red-950/80 transition text-red-400 hover:text-red-300"
            title="Delete Image"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : isTextSelected ? (
        <div
          data-bubble-menu
          style={{
            position: 'fixed',
            top: `${bubblePos.top}px`,
            left: `${bubblePos.left}px`,
            transform: 'translate(-50%, -100%)',
          }}
          className="z-50 flex items-center gap-0.5 rounded-xl border border-zinc-700/80 bg-zinc-900/95 p-1 text-white shadow-2xl backdrop-blur-md animate-in fade-in zoom-in-95 duration-150 select-none"
        >
          <button
            type="button"
            onMouseDown={event => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={`rounded p-1.5 hover:bg-zinc-800 transition ${
              editor.isActive('bold') ? 'bg-zinc-800 text-blue-400' : 'text-zinc-300'
            }`}
            title="Bold (Cmd+B)"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onMouseDown={event => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={`rounded p-1.5 hover:bg-zinc-800 transition ${
              editor.isActive('italic') ? 'bg-zinc-800 text-blue-400' : 'text-zinc-300'
            }`}
            title="Italic (Cmd+I)"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onMouseDown={event => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={`rounded p-1.5 hover:bg-zinc-800 transition ${
              editor.isActive('strike') ? 'bg-zinc-800 text-blue-400' : 'text-zinc-300'
            }`}
            title="Strikethrough"
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onMouseDown={event => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleCode().run()}
            className={`rounded p-1.5 hover:bg-zinc-800 transition ${
              editor.isActive('code') ? 'bg-zinc-800 text-blue-400' : 'text-zinc-300'
            }`}
            title="Inline Code"
          >
            <Code className="h-3.5 w-3.5" />
          </button>

          <div className="h-3.5 w-px bg-zinc-700 mx-0.5" />

          <button
            type="button"
            onMouseDown={event => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={`rounded p-1.5 hover:bg-zinc-800 transition ${
              editor.isActive('heading', { level: 2 }) ? 'bg-zinc-800 text-blue-400' : 'text-zinc-300'
            }`}
            title="Heading 2"
          >
            <Heading2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onMouseDown={event => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            className={`rounded p-1.5 hover:bg-zinc-800 transition ${
              editor.isActive('heading', { level: 3 }) ? 'bg-zinc-800 text-blue-400' : 'text-zinc-300'
            }`}
            title="Heading 3"
          >
            <Heading3 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onMouseDown={event => event.preventDefault()}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={`rounded p-1.5 hover:bg-zinc-800 transition ${
              editor.isActive('blockquote') ? 'bg-zinc-800 text-blue-400' : 'text-zinc-300'
            }`}
            title="Quote"
          >
            <Quote className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onMouseDown={event => event.preventDefault()}
            onClick={() => openLink()}
            className={`rounded p-1.5 hover:bg-zinc-800 transition ${
              editor.isActive('link') ? 'bg-zinc-800 text-blue-400' : 'text-zinc-300'
            }`}
            title="Add or edit link (⌘K / Ctrl+K)"
            aria-label="Add or edit link"
          >
            <LinkIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null
    ) : null

  const toolbarContent = (
    <div className="flex flex-wrap items-center justify-between gap-1 border-b border-zinc-200/80 bg-zinc-50/70 p-2 text-zinc-600">
      <div className="flex flex-wrap items-center gap-1">
        <ToggleButton
          label="Bold (Cmd+B)"
          isIconOnly
          size="sm"
          isPressed={editor.isActive('bold')}
          icon={<Bold className="h-4 w-4" />}
          onPressedChange={() => editor.chain().focus().toggleBold().run()}
        />

        <ToggleButton
          label="Italic (Cmd+I)"
          isIconOnly
          size="sm"
          isPressed={editor.isActive('italic')}
          icon={<Italic className="h-4 w-4" />}
          onPressedChange={() => editor.chain().focus().toggleItalic().run()}
        />

        <ToggleButton
          label="Strikethrough"
          isIconOnly
          size="sm"
          isPressed={editor.isActive('strike')}
          icon={<Strikethrough className="h-4 w-4" />}
          onPressedChange={() => editor.chain().focus().toggleStrike().run()}
        />

        <ToggleButton
          label="Inline Code"
          isIconOnly
          size="sm"
          isPressed={editor.isActive('code')}
          icon={<Code className="h-4 w-4" />}
          onPressedChange={() => editor.chain().focus().toggleCode().run()}
        />

        <div className="h-4 w-px bg-zinc-200 mx-1"></div>

        <ToggleButton
          label="Heading 1"
          isIconOnly
          size="sm"
          isPressed={editor.isActive('heading', { level: 1 })}
          icon={<Heading1 className="h-4 w-4" />}
          onPressedChange={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        />

        <ToggleButton
          label="Heading 2"
          isIconOnly
          size="sm"
          isPressed={editor.isActive('heading', { level: 2 })}
          icon={<Heading2 className="h-4 w-4" />}
          onPressedChange={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        />

        <ToggleButton
          label="Heading 3"
          isIconOnly
          size="sm"
          isPressed={editor.isActive('heading', { level: 3 })}
          icon={<Heading3 className="h-4 w-4" />}
          onPressedChange={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        />

        <div className="h-4 w-px bg-zinc-200 mx-1"></div>

        <ToggleButton
          label="Bullet List"
          isIconOnly
          size="sm"
          isPressed={editor.isActive('bulletList')}
          icon={<List className="h-4 w-4" />}
          onPressedChange={() => editor.chain().focus().toggleBulletList().run()}
        />

        <ToggleButton
          label="Numbered List"
          isIconOnly
          size="sm"
          isPressed={editor.isActive('orderedList')}
          icon={<ListOrdered className="h-4 w-4" />}
          onPressedChange={() => editor.chain().focus().toggleOrderedList().run()}
        />

        <ToggleButton
          label="Blockquote"
          isIconOnly
          size="sm"
          isPressed={editor.isActive('blockquote')}
          icon={<Quote className="h-4 w-4" />}
          onPressedChange={() => editor.chain().focus().toggleBlockquote().run()}
        />

        <IconButton
          label={thai ? 'เพิ่มหรือแก้ไขลิงก์' : 'Add or edit link'}
          size="sm"
          isDisabled={activeTab !== 'edit'}
          tooltip={thai ? 'ลิงก์ (⌘K / Ctrl+K)' : 'Link (⌘K / Ctrl+K)'}
          aria-keyshortcuts="Meta+K Control+K"
          icon={<LinkIcon className="h-4 w-4" />}
          onClick={() => openLink()}
        />

        {!writingLayout && (
          <EditorInsertMenu
            editor={editor}
            enabled={activeTab === 'edit' && !showVaultDrawer && !linkForm && imageCaption === null}
            thai={thai}
            onCommand={chooseInsertCommand}
          />
        )}

        <div className="h-4 w-px bg-zinc-200 mx-1"></div>

        <IconButton
          label="Undo"
          size="sm"
          isDisabled={!editor.can().undo()}
          icon={<Undo className="h-4 w-4" />}
          onClick={() => editor.chain().focus().undo().run()}
        />

        <IconButton
          label="Redo"
          size="sm"
          isDisabled={!editor.can().redo()}
          icon={<Redo className="h-4 w-4" />}
          onClick={() => editor.chain().focus().redo().run()}
        />
      </div>

      {/* Right Toolbar Controls: Word count, Goal tracker, Preview toggle, Zen mode */}
      <div className="flex items-center gap-2">
        {thai && (
          <span className="hidden sm:inline-flex items-center font-mono text-[11px] text-zinc-400 px-2 py-1">
            {metricsLabel}
          </span>
        )}

        {!thai && (
        <div className="relative" ref={goalMenuRef}>
          <button
            type="button"
            onClick={() => setShowGoalMenu(!showGoalMenu)}
            className={`hidden sm:inline-flex items-center gap-1.5 font-mono text-[11px] px-2 py-1 rounded-md border transition ${
              wordGoal > 0
                ? isGoalReached
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-indigo-200 bg-indigo-50/60 text-indigo-700'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 hover:bg-zinc-100'
            }`}
            title="Word count & writing goals"
          >
            {wordGoal > 0 ? (
              <>
                <div className="relative flex items-center justify-center h-3.5 w-3.5">
                  <svg className="h-3.5 w-3.5 -rotate-90" viewBox="0 0 20 20">
                    <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-zinc-200" />
                    <circle
                      cx="10"
                      cy="10"
                      r="8"
                      fill="none"
                      stroke={isGoalReached ? '#10B981' : '#6366F1'}
                      strokeWidth="2.5"
                      strokeDasharray={50.26}
                      strokeDashoffset={50.26 - (50.26 * Math.min(100, percent)) / 100}
                      strokeLinecap="round"
                      className="transition-all duration-300"
                    />
                  </svg>
                </div>
                <span>
                  {wordCount}/{wordGoal} w ({percent}%)
                </span>
                {isGoalReached && <Check className="h-3 w-3 text-emerald-600" />}
              </>
            ) : (
              <>
                <Target className="h-3 w-3 text-zinc-400" />
                <span>{wordCount} words · {readingMinutes} min</span>
              </>
            )}
          </button>

          {/* Goal Popover */}
          {showGoalMenu && (
            <div className="absolute right-0 top-full mt-1.5 z-50 w-64 rounded-element border border-zinc-200 bg-white p-3 shadow-lg animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-2 border-b border-zinc-100">
                <span className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 text-indigo-600" />
                  Writing Goal
                </span>
                {wordGoal > 0 && (
                  <button
                    type="button"
                    onClick={() => setAndSaveGoal(0)}
                    className="text-[10px] text-zinc-400 hover:text-red-600 font-medium"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="py-2.5">
                <p className="text-[11px] text-zinc-500 mb-2">Preset targets:</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {[300, 500, 1000, 1500, 2000, 3000].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setAndSaveGoal(t)}
                      className={`text-[11px] py-1 px-1.5 rounded border transition text-center font-mono ${
                        wordGoal === t
                          ? 'border-indigo-600 bg-indigo-50 font-bold text-indigo-900'
                          : 'border-zinc-200 hover:bg-zinc-50 text-zinc-700'
                      }`}
                    >
                      {t.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-zinc-100 flex items-center gap-1.5">
                <input
                  type="number"
                  placeholder="Custom target"
                  value={customGoalInput}
                  onChange={(e) => setCustomGoalInput(e.target.value)}
                  className="w-full text-xs rounded border border-zinc-200 px-2 py-1 font-mono focus:border-zinc-900 focus:outline-none"
                  min="50"
                  max="100000"
                />
                <Button
                  label="Set writing goal"
                  variant="primary"
                  size="sm"
                  isDisabled={!customGoalInput || Number(customGoalInput) <= 0}
                  onClick={() => {
                    const n = Number(customGoalInput)
                    if (n > 0) {
                      setAndSaveGoal(n)
                      setCustomGoalInput('')
                    }
                  }}
                >
                  Set
                </Button>
              </div>
            </div>
          )}
        </div>
        )}

        {/* Document Outline / Table of Contents Menu */}
        <div className="relative" ref={outlineMenuRef}>
          <IconButton
            label="Document Outline & Table of Contents"
            size="sm"
            icon={<Compass className="h-3.5 w-3.5" />}
            onClick={() => setShowOutlineMenu(!showOutlineMenu)}
          />

          {showOutlineMenu && (
            <div className="absolute right-0 top-full mt-1.5 z-50 w-72 rounded-element border border-zinc-200 bg-white p-3 shadow-lg animate-in fade-in zoom-in-95 max-h-80 overflow-y-auto">
              <div className="flex items-center justify-between pb-2 border-b border-zinc-100">
                <span className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                  <Compass className="h-3.5 w-3.5 text-indigo-600" />
                  Document Outline
                </span>
                <span className="text-[10px] font-mono text-zinc-400">
                  {getHeadings().length} section{getHeadings().length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="py-2 space-y-1">
                {getHeadings().length === 0 ? (
                  <p className="text-[11px] text-zinc-400 py-3 text-center italic">
                    No headings found yet. Use H1 or H2 to structure your article.
                  </p>
                ) : (
                  getHeadings().map((h, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        editor?.commands.setTextSelection(h.pos)
                        editor?.commands.scrollIntoView()
                        setShowOutlineMenu(false)
                      }}
                      className="w-full text-left rounded-md px-2 py-1 text-xs hover:bg-zinc-100 transition flex items-center gap-2 group"
                      style={{ paddingLeft: `${(h.level - 1) * 12 + 8}px` }}
                    >
                      <span className="text-[9px] font-mono uppercase px-1 py-0.5 rounded bg-zinc-100 text-zinc-500 group-hover:bg-zinc-200 shrink-0">
                        H{h.level}
                      </span>
                      <span className="truncate text-zinc-700 group-hover:text-zinc-900">
                        {h.text}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <SegmentedControl
          label="Editor mode"
          value={activeTab}
          onChange={(v) => setActiveTab(v as 'edit' | 'preview')}
          size="sm"
        >
          <SegmentedControlItem value="edit" label="Edit" />
          <SegmentedControlItem value="preview" label="Preview" />
        </SegmentedControl>

        <ToggleButton
          label="Zen Focus Mode (Cmd+Shift+F)"
          isIconOnly
          size="sm"
          isPressed={isZenMode}
          icon={isZenMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          onPressedChange={(pressed) => setIsZenMode(pressed)}
        />
      </div>
    </div>
  )

  const writerToolbar = (
    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-console-line px-2 pb-2">
      <div className="flex flex-wrap items-center gap-2">
        <EditorInsertMenu
          editor={editor}
          enabled={activeTab === 'edit' && !showVaultDrawer && !linkForm && imageCaption === null}
          thai={thai}
          contextual
          onCommand={chooseInsertCommand}
        />
        {activeTab === 'edit' && (
          <details>
            <summary className="cursor-pointer rounded-inner px-2 py-1 text-sm text-console-muted">
              {thai ? 'จัดรูปแบบ' : 'Formatting'}
            </summary>
            {toolbarContent}
          </details>
        )}
      </div>
      {!isZenMode && <IconButton label="Zen focus mode" size="sm" variant="ghost"
        icon={<Maximize2 className="h-4 w-4" aria-hidden="true" />} onClick={() => setIsZenMode(true)} />}
    </div>
  )

  const uploadBanner = (
    <>
      {uploadingImage && (
        <div role="status" className="flex items-center gap-2 border-b border-console-line px-4 py-2 text-sm text-console-ink">
          <Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
          {thai ? 'กำลังอัปโหลดรูป…' : 'Uploading image…'}
        </div>
      )}
      {imageUploadError && (
        <div className="flex flex-wrap items-center gap-2 border-b border-console-line px-4 py-2 text-sm text-console-ink">
          <span role="alert">{imageUploadError}</span>
          <Button label={thai ? 'ลองอีกครั้ง' : 'Retry'} variant="secondary" size="sm" onClick={() => void uploadAndInsertImage()} />
          <Button label={thai ? 'ปิด' : 'Dismiss'} variant="ghost" size="sm" onClick={() => {
            pendingUpload.current?.target.dispose()
            pendingUpload.current = null
            setImageUploadError('')
          }} />
        </div>
      )}
    </>
  )

  const editorOverlays = (
    <>
      <MediaVaultDrawer
        isOpen={showVaultDrawer}
        onClose={closeOverlay}
        blogId={blogId}
        thai={thai}
        onInsertImage={(url, alt, caption) => {
          const target = overlayTarget.current?.resolve()
          return Boolean(target && insertImage(editor, target, url, alt, slashText.current, false, caption))
        }}
      />
      {linkForm && (
        <EditorLinkDialog
          {...linkForm}
          thai={thai}
          publicPostUrl={publicPostUrl}
          onSave={saveLink}
          onRemove={removeLink}
          onClose={closeOverlay}
        />
      )}
      {imageCaption !== null && (
        <ImageCaptionDialog
          initialCaption={imageCaption.caption}
          initialAlt={imageCaption.alt}
          thai={thai}
          onClose={closeOverlay}
          onSave={(caption, alt) => {
            const selection = overlayTarget.current?.resolve()
            const saved = Boolean(selection && setImageCaption(editor, selection, caption, alt))
            if (saved) closeOverlay()
            return saved
          }}
        />
      )}
    </>
  )

  const blockControls = activeTab === 'edit' && <ArticleBlockControls editor={editor} thai={thai}
    onEditCaption={openImageCaption} onUseImageAsCover={onUseImageAsCover} />

  const contentRenderer = activeTab === 'preview' ? (
    <ArticlePreview
      html={prepareArticleHtml(editor.getHTML()).html}
      blogId={blogId}
      languageCode={languageCode}
      thai={thai}
      title={previewTitle}
      subtitle={previewSubtitle}
      slug={previewSlug}
      postId={previewPostId}
      isFeatured={previewIsFeatured}
      isPage={previewIsPage}
      featuredImageUrl={featuredImageUrl}
      description={previewDescription}
      canonicalUrl={previewCanonicalUrl}
      publishedAt={previewPublishedAt}
      tagIds={previewTagIds}
      publicPostUrl={publicPostUrl}
    />
  ) : (
    <EditorContent
      editor={editor}
      lang={languageCode}
      onKeyDownCapture={event => {
        if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229 || editor.view.composing ||
          event.altKey || event.shiftKey || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) openLink()
      }}
      onClickCapture={event => {
        const anchor = (event.target as Element).closest<HTMLAnchorElement>('a[href]')
        if (anchor && editor.view.dom.contains(anchor)) {
          event.preventDefault()
          event.stopPropagation()
          openLink(anchor)
        }
      }}
    />
  )

  // Fullscreen Zen Mode Portal
  if (isZenMode) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-white overflow-y-auto animate-in fade-in duration-200">
        {floatingBubbleMenu}
        {uploadBanner}
        {/* Floating Zen Header Bar */}
        <div className="sticky top-0 z-40 flex items-center justify-between border-b border-zinc-200/80 bg-white/90 px-6 py-3 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <Button
              label="Exit Zen Mode (Esc)"
              variant="secondary"
              size="sm"
              icon={<Minimize2 className="h-3.5 w-3.5" />}
              onClick={() => setIsZenMode(false)}
            />
            {wordGoal > 0 ? (
              <span className={`inline-flex items-center gap-1.5 font-mono text-xs px-2.5 py-1 rounded-md border ${
                isGoalReached
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-indigo-200 bg-indigo-50/60 text-indigo-700'
              }`}>
                <div className="relative flex items-center justify-center h-3.5 w-3.5">
                  <svg className="h-3.5 w-3.5 -rotate-90" viewBox="0 0 20 20">
                    <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-zinc-200" />
                    <circle
                      cx="10"
                      cy="10"
                      r="8"
                      fill="none"
                      stroke={isGoalReached ? '#10B981' : '#6366F1'}
                      strokeWidth="2.5"
                      strokeDasharray={50.26}
                      strokeDashoffset={50.26 - (50.26 * Math.min(100, percent)) / 100}
                      strokeLinecap="round"
                      className="transition-all duration-300"
                    />
                  </svg>
                </div>
                <span>
                  {wordCount} / {wordGoal} words ({percent}%)
                </span>
                {isGoalReached && <Check className="h-3.5 w-3.5 text-emerald-600" />}
              </span>
            ) : (
              <span className="font-mono text-xs text-zinc-400">
                {thai
                  ? metricsLabel
                  : `${wordCount} words · ${readingMinutes} min read`}
              </span>
            )}
          </div>

          <SegmentedControl
            label="Editor mode"
            value={activeTab}
            onChange={(v) => setActiveTab(v as 'edit' | 'preview')}
            size="sm"
          >
            <SegmentedControlItem value="edit" label="Edit" />
            <SegmentedControlItem value="preview" label="Preview" />
          </SegmentedControl>
        </div>

        {/* Zen Writing Canvas */}
        <div className="mx-auto w-full max-w-5xl px-2 py-6 sm:px-6 sm:py-12 flex-1">
          {writingLayout ? writerToolbar : toolbarContent}
          {blockControls}
          <div className="editor-writing-frame editor-writing-frame-zen">
            {contentRenderer}
          </div>
        </div>
        {editorOverlays}
      </div>
    )
  }

  if (embedded) {
    return (
      <div className="w-full flex flex-col">
        {floatingBubbleMenu}
        {uploadBanner}
        {writingLayout ? writerToolbar : toolbarContent}
        {blockControls}
        <div className="editor-writing-frame">
          {contentRenderer}
        </div>
        {editorOverlays}
      </div>
    )
  }

  return (
    <div className="rounded-container border border-zinc-200/90 bg-white shadow-astryx-low overflow-hidden focus-within:border-zinc-300">
      {floatingBubbleMenu}
      {uploadBanner}
      {toolbarContent}
      {blockControls}
      <div className="editor-writing-frame">
        {contentRenderer}
      </div>
      {editorOverlays}
    </div>
  )
}
