'use client'

import React from 'react'
import { Command } from 'lucide-react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'

interface KeyboardShortcutsModalProps {
  isOpen: boolean
  onClose: () => void
}

interface ShortcutItem {
  label: string
  keys: string[]
}

const SHORTCUT_GROUPS: { category: string; shortcuts: ShortcutItem[] }[] = [
  {
    category: 'Editor Navigation & Mode',
    shortcuts: [
      { label: 'Toggle Zen focus writing canvas', keys: ['⌘', 'Shift', 'F'] },
      { label: 'Save draft snapshot', keys: ['⌘', 'S'] },
      { label: 'Exit Zen mode / Dismiss modal', keys: ['Esc'] },
      { label: 'Open shortcuts cheat sheet', keys: ['?'] },
    ],
  },
  {
    category: 'Inline Text Formatting',
    shortcuts: [
      { label: 'Bold selection', keys: ['⌘', 'B'] },
      { label: 'Italic selection', keys: ['⌘', 'I'] },
      { label: 'Strikethrough', keys: ['⌘', 'Shift', 'X'] },
      { label: 'Inline code snippet', keys: ['⌘', 'E'] },
      { label: 'Add or edit a link in the post body', keys: ['⌘', 'K'] },
    ],
  },
  {
    category: 'Blocks & Structure',
    shortcuts: [
      { label: 'Heading 1', keys: ['⌘', 'Opt', '1'] },
      { label: 'Heading 2', keys: ['⌘', 'Opt', '2'] },
      { label: 'Bullet list', keys: ['⌘', 'Shift', '8'] },
      { label: 'Ordered list', keys: ['⌘', 'Shift', '7'] },
      { label: 'Blockquote callout', keys: ['⌘', 'Shift', 'B'] },
      { label: 'Open insert commands at the start of a paragraph', keys: ['/'] },
    ],
  },
]

export default function KeyboardShortcutsModal({
  isOpen,
  onClose,
}: KeyboardShortcutsModalProps) {
  if (!isOpen) return null

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={(open) => !open && onClose()}
      purpose="info"
      width={512}
    >
      <DialogHeader
        title="Keyboard Shortcuts"
        subtitle="TopLog Studio authoring accelerator"
        onOpenChange={onClose}
        startContent={
          <div className="flex h-8 w-8 items-center justify-center rounded-inner bg-neutral-100 text-neutral-900 shadow-astryx-low">
            <Command className="h-4 w-4" />
          </div>
        }
      />

      <div className="mt-4 space-y-6 max-h-[60vh] overflow-y-auto pr-1">
        {SHORTCUT_GROUPS.map((group) => (
          <div key={group.category} className="space-y-2.5">
            <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-neutral-400">
              {group.category}
            </span>
            <div className="space-y-1.5">
              {group.shortcuts.map((sc) => (
                <div
                  key={sc.label}
                  className="flex items-center justify-between rounded-inner px-2.5 py-1.5 hover:bg-neutral-50 transition"
                >
                  <span className="text-xs text-neutral-700">{sc.label}</span>
                  <div className="flex items-center gap-1">
                    {sc.keys.map((k) => (
                      <kbd
                        key={k}
                        className="min-w-5 inline-flex items-center justify-center rounded-inner border border-neutral-200 bg-neutral-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-neutral-700 shadow-astryx-low"
                      >
                        {k}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 pt-4 border-t border-neutral-100 flex items-center justify-between text-xs text-neutral-400 font-mono">
        <span>Tip: On Windows / Linux use Ctrl in place of ⌘</span>
        <Button label="Got it" variant="primary" size="sm" onClick={onClose} />
      </div>
    </Dialog>
  )
}
