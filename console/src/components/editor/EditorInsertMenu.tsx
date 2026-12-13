'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { Editor } from '@tiptap/core'
import { Code, Heading2, Heading3, Image, Info, List, ListOrdered, Minus, Plus, Quote, Table2 } from 'lucide-react'
import { Button } from '@astryxdesign/core/Button'
import { getSlashQuery, searchInsertCommands, type InsertCommand } from './editor-actions'

const icons = { image: Image, h2: Heading2, h3: Heading3, bullet: List, numbered: ListOrdered, quote: Quote, code: Code, table: Table2, callout: Info, divider: Minus }
type SlashQuery = NonNullable<ReturnType<typeof getSlashQuery>>

export default function EditorInsertMenu({ editor, enabled, thai, contextual = false, onCommand }: {
  editor: Editor
  enabled: boolean
  thai: boolean
  contextual?: boolean
  onCommand: (command: InsertCommand['id'], slash?: SlashQuery) => void
}) {
  const id = useId()
  const trigger = useRef<HTMLSpanElement>(null)
  const gutterTrigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const dismissed = useRef<number | null>(null)
  const [slash, setSlash] = useState<SlashQuery | null>(null)
  const [toolbarOpen, setToolbarOpen] = useState(false)
  const [fromGutter, setFromGutter] = useState(false)
  const [gutter, setGutter] = useState<{ left: number; top: number } | null>(null)
  const [searchValue, setSearchValue] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [placement, setPlacement] = useState({ left: 0, top: 0, maxHeight: 0 })
  const query = toolbarOpen ? searchValue : slash?.query ?? ''
  const options = searchInsertCommands(query)
  const open = enabled && (toolbarOpen || Boolean(slash))
  const visible = open && placement.maxHeight > 0

  useEffect(() => {
    if (!contextual || !enabled) return
    const update = () => {
      const { selection } = editor.state
      if ((!editor.view.hasFocus() && !(toolbarOpen && fromGutter)) || editor.view.composing ||
        !selection.empty || selection.$from.parent.type.name !== 'paragraph' || selection.$from.parent.content.size) {
        setGutter(null)
        return
      }
      const caret = editor.view.coordsAtPos(selection.from)
      const frame = editor.view.dom.getBoundingClientRect()
      setGutter({ left: Math.max(frame.left, caret.left - 36), top: caret.top - 3 })
    }
    editor.on('transaction', update)
    editor.on('focus', update)
    editor.on('blur', update)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    update()
    return () => {
      editor.off('transaction', update)
      editor.off('focus', update)
      editor.off('blur', update)
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [contextual, editor, enabled, toolbarOpen, fromGutter])

  const updateSlash = useCallback(() => {
    if (!enabled || toolbarOpen || !editor.view.hasFocus() || editor.view.composing) return
    const next = getSlashQuery(editor)
    if (next?.from !== dismissed.current) dismissed.current = null
    setSlash(current => {
      if (!next || next.from === dismissed.current) return null
      return current?.from === next.from && current.to === next.to && current.query === next.query ? current : next
    })
  }, [editor, enabled, toolbarOpen])

  useEffect(() => {
    const dom = editor.view.dom
    let frame = 0
    const afterComposition = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(updateSlash)
    }
    const blur = () => setSlash(null)
    editor.on('transaction', updateSlash)
    editor.on('focus', updateSlash)
    dom.addEventListener('compositionend', afterComposition)
    dom.addEventListener('blur', blur)
    return () => {
      cancelAnimationFrame(frame)
      editor.off('transaction', updateSlash)
      editor.off('focus', updateSlash)
      dom.removeEventListener('compositionend', afterComposition)
      dom.removeEventListener('blur', blur)
    }
  }, [editor, updateSlash])

  useEffect(() => {
    setActiveIndex(0)
  }, [query, toolbarOpen])

  useEffect(() => {
    if (toolbarOpen && visible && !menu.current?.contains(document.activeElement)) {
      search.current?.focus({ preventScroll: true })
    }
  }, [toolbarOpen, visible])

  useEffect(() => {
    if (!open) return
    const position = () => {
      const currentSlash = toolbarOpen ? null : getSlashQuery(editor)
      const anchor = toolbarOpen
        ? (fromGutter ? gutterTrigger : trigger).current?.getBoundingClientRect()
        : currentSlash && editor.view.coordsAtPos(currentSlash.to)
      if (!anchor) return
      const viewport = window.visualViewport
      const width = viewport?.width ?? window.innerWidth
      const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight)
      const topEdge = (viewport?.offsetTop ?? 0) + 8
      const leftEdge = (viewport?.offsetLeft ?? 0) + 8
      if (anchor.top >= bottom || anchor.bottom <= topEdge) {
        setPlacement({ left: 0, top: 0, maxHeight: 0 })
        return
      }
      const below = Math.max(0, bottom - anchor.bottom - 16)
      const above = Math.max(0, anchor.top - topEdge - 6)
      const preferredHeight = Math.min(320, menu.current?.scrollHeight ?? 320)
      const placeAbove = below < preferredHeight && above > below
      const maxHeight = Math.max(0, Math.min(320, placeAbove ? above : below))

      setPlacement({
        left: Math.max(leftEdge, Math.min(anchor.left, leftEdge + width - 16 - Math.min(320, width - 16))),
        top: placeAbove ? Math.max(topEdge, anchor.top - 6 - Math.min(preferredHeight, maxHeight)) : anchor.bottom + 6,
        maxHeight,
      })
    }
    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    window.visualViewport?.addEventListener('resize', position)
    window.visualViewport?.addEventListener('scroll', position)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
      window.visualViewport?.removeEventListener('resize', position)
      window.visualViewport?.removeEventListener('scroll', position)
    }
  }, [open, editor, toolbarOpen, fromGutter, gutter?.left, gutter?.top, slash, options.length])

  const close = (restoreFocus = false) => {
    if (slash) dismissed.current = slash.from
    setSlash(null)
    setToolbarOpen(false)
    if (restoreFocus && toolbarOpen) {
      if (fromGutter) editor.view.focus()
      else trigger.current?.querySelector('button')?.focus()
    }
  }

  const choose = (command: InsertCommand) => {
    close()
    onCommand(command.id, toolbarOpen ? undefined : slash ?? undefined)
  }

  const handleKeys = (event: KeyboardEvent) => {
    if (!open || event.isComposing || editor.view.composing || event.keyCode === 229) return
    if (event.key === 'Tab' && !toolbarOpen) {
      close()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close(true)
    } else if (options.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      event.stopPropagation()
      const step = event.key === 'ArrowDown' ? 1 : -1
      const next = (activeIndex + step + options.length) % options.length
      setActiveIndex(next)
      const nextButton = menu.current?.querySelectorAll('button')[next]
      if (toolbarOpen && event.target instanceof HTMLButtonElement) nextButton?.focus({ preventScroll: true })
      nextButton?.scrollIntoView?.({ block: 'nearest' })
    } else if (event.key === 'Enter' && options[activeIndex]) {
      event.preventDefault()
      event.stopPropagation()
      choose(options[activeIndex])
    }
  }

  useEffect(() => {
    if (!open) return
    const dom = editor.view.dom
    const keydown = (event: KeyboardEvent) => {
      if (!toolbarOpen) handleKeys(event)
    }
    const outside = (event: PointerEvent) => {
      const target = event.target as Node
      if (!menu.current?.contains(target) && !trigger.current?.contains(target) &&
        !gutterTrigger.current?.contains(target) && (toolbarOpen || !dom.contains(target))) close()
    }
    dom.addEventListener('keydown', keydown, true)
    document.addEventListener('pointerdown', outside)
    return () => {
      dom.removeEventListener('keydown', keydown, true)
      document.removeEventListener('pointerdown', outside)
    }
  })

  return (
    <>
      <span ref={trigger} className="inline-flex">
        <Button
          label={thai ? 'แทรก' : 'Insert'}
          variant="secondary"
          size="sm"
          isDisabled={!enabled}
          icon={<Plus className="h-4 w-4" aria-hidden="true" />}
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => {
            if (toolbarOpen) close(true)
            else {
              setSlash(null)
              setSearchValue('')
              setFromGutter(false)
              setToolbarOpen(true)
            }
          }}
        />
      </span>
      {enabled && contextual && gutter && (!toolbarOpen || fromGutter) && (
        <button
          ref={gutterTrigger}
          type="button"
          aria-label={thai ? 'แทรกที่ย่อหน้านี้' : 'Insert at this paragraph'}
          aria-expanded={toolbarOpen && fromGutter}
          aria-controls={toolbarOpen && fromGutter ? id : undefined}
          tabIndex={-1}
          style={gutter}
          className="fixed z-40 hidden h-7 w-7 items-center justify-center rounded-full border border-console-line bg-console-panel text-console-ink hover:bg-console-selection sm:flex"
          onMouseDown={event => event.preventDefault()}
          onClick={() => {
            if (toolbarOpen && fromGutter) close(true)
            else {
              setSlash(null)
              setSearchValue('')
              setFromGutter(true)
              setToolbarOpen(true)
            }
          }}
        >
          <Plus size={16} aria-hidden="true" />
        </button>
      )}
      <span className="sr-only" role="status">
        {open && (options[activeIndex] ? (thai ? options[activeIndex].thai : options[activeIndex].label) : (thai ? 'ไม่พบคำสั่ง' : 'No matching commands'))}
      </span>
      {open && (
        <div
          ref={menu}
          id={id}
          role="group"
          aria-label={thai ? 'คำสั่งแทรก' : 'Insert commands'}
          className="fixed z-[60] w-[min(20rem,calc(100vw-16px))] overflow-y-auto overscroll-contain rounded-element border border-console-line bg-console-panel p-2 text-console-ink shadow-astryx-mid"
          style={{ ...placement, visibility: placement.maxHeight ? undefined : 'hidden' }}
          onBlur={event => {
            if (toolbarOpen && !event.currentTarget.contains(event.relatedTarget)) close()
          }}
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.target === search.current) handleKeys(event.nativeEvent)
          }}
        >
          {toolbarOpen ? (
            <input
              ref={search}
              type="search"
              aria-label={thai ? 'ค้นคำสั่ง' : 'Search commands'}
              placeholder={thai ? 'ค้นคำสั่ง…' : 'Search commands…'}
              value={searchValue}
              onChange={event => setSearchValue(event.target.value)}
              className="mb-1 w-full rounded-inner border border-console-line bg-console-paper px-3 py-2 text-sm"
            />
          ) : (
            <p className="px-2 py-1 text-sm font-medium text-console-muted">{thai ? 'คำสั่งแทรก' : 'Insert commands'}</p>
          )}
          {options.length === 0 && <p className="px-2 py-3 text-sm text-console-muted">{thai ? 'ไม่พบคำสั่ง' : 'No matching commands'}</p>}
          {options.map((command, index) => {
            const Icon = icons[command.id]
            return (
              <button
                type="button"
                key={command.id}
                tabIndex={toolbarOpen ? 0 : -1}
                onMouseDown={event => { if (!toolbarOpen) event.preventDefault() }}
                onClick={() => choose(command)}
                onFocus={() => setActiveIndex(index)}
                className={`flex w-full items-center gap-3 rounded-inner px-2 py-2 text-start hover:bg-console-selection ${index === activeIndex ? 'bg-console-selection' : ''}`}
              >
                <Icon className="h-4 w-4 shrink-0 text-console-muted" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{thai ? command.thai : command.label}</span>
                  <span className="block text-sm text-console-muted">{thai ? command.thaiDetails : command.details}</span>
                </span>
                <span className="font-mono text-xs text-console-muted">/{command.id}</span>
              </button>
            )
          })}
        </div>
      )}
    </>
  )
}
