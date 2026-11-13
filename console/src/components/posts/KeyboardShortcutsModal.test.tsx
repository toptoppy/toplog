import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import KeyboardShortcutsModal from './KeyboardShortcutsModal'

/**
 * Matches the shallowest element whose full textContent equals `text`.
 * Astryx components (Badge, Button) may split a label across nested
 * spans, so plain getByText (which only reads direct text nodes) can
 * miss them.
 */
function getByShallowText(text: string) {
  return screen.getByText((content, element) => {
    if (!element || element.textContent !== text) return false
    return !Array.from(element.children).some((child) => child.textContent === text)
  })
}

describe('KeyboardShortcutsModal', () => {
  it('does not render when isOpen is false', () => {
    const { container } = render(<KeyboardShortcutsModal isOpen={false} onClose={vi.fn()} />)
    expect(container.firstChild).toBeNull()
  })

  it('renders all shortcut categories and responds to close trigger', () => {
    const onClose = vi.fn()
    render(<KeyboardShortcutsModal isOpen={true} onClose={onClose} />)

    expect(screen.getByText('Keyboard Shortcuts')).toBeInTheDocument()
    expect(screen.getByText('Editor Navigation & Mode')).toBeInTheDocument()
    expect(screen.getByText('Inline Text Formatting')).toBeInTheDocument()
    expect(screen.getByText('Blocks & Structure')).toBeInTheDocument()

    // Test dismiss button (Astryx Button label may be split across spans)
    const gotItBtn = getByShallowText('Got it')
    fireEvent.click(gotItBtn)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
