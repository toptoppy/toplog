import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import AddLanguageModal from './AddLanguageModal'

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

describe('AddLanguageModal', () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    newLangCode: 'th',
    setNewLangCode: vi.fn(),
    onAdd: vi.fn(),
    existingLanguages: ['en'],
  }

  it('renders nothing when isOpen is false', () => {
    const { container } = render(<AddLanguageModal {...defaultProps} isOpen={false} />)
    expect(container.firstChild).toBeNull()
  })

  it('renders English and Thai language options when isOpen is true', () => {
    render(<AddLanguageModal {...defaultProps} />)
    expect(screen.getByText('Add Language Variant')).toBeInTheDocument()
    expect(screen.getByText(/ภาษาไทย \(Thai\)/i)).toBeInTheDocument()
    expect(screen.getByText(/English \(English\)/i)).toBeInTheDocument()
  })

  it('disables already added language and marks it as Added', () => {
    render(<AddLanguageModal {...defaultProps} existingLanguages={['en']} />)
    expect(getByShallowText('Added')).toBeInTheDocument()
    const enButton = screen.getByRole('button', { name: /English/i })
    expect(enButton).toBeDisabled()
  })

  it('allows clicking an available language to select it', () => {
    const setNewLangCode = vi.fn()
    render(
      <AddLanguageModal
        {...defaultProps}
        existingLanguages={['en']}
        newLangCode=""
        setNewLangCode={setNewLangCode}
      />
    )

    const thButton = screen.getByRole('button', { name: /ภาษาไทย/i })
    expect(thButton).not.toBeDisabled()
    fireEvent.click(thButton)
    expect(setNewLangCode).toHaveBeenCalledWith('th')
  })

  it('triggers onAdd when Add Variant is clicked with valid selection', () => {
    const onAdd = vi.fn()
    render(<AddLanguageModal {...defaultProps} onAdd={onAdd} />)

    const addButton = screen.getByRole('button', { name: /Add Variant/i })
    // Astryx disables via aria-disabled instead of native disabled.
    expect(addButton).not.toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(addButton)
    expect(onAdd).toHaveBeenCalledTimes(1)
  })

  it('disables Add Variant when no language is selected or language is already added', () => {
    render(<AddLanguageModal {...defaultProps} newLangCode="" />)
    const addButton = screen.getByRole('button', { name: /Add Variant/i })
    expect(addButton).toHaveAttribute('aria-disabled', 'true')
  })

  it('triggers onClose when Cancel is clicked', () => {
    const onClose = vi.fn()
    render(<AddLanguageModal {...defaultProps} onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
