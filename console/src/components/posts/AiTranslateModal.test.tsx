import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import AiTranslateModal from './AiTranslateModal'

/**
 * Matches the shallowest element whose full textContent equals `text`
 * (or matches, when `text` is a RegExp). Astryx components (Badge,
 * Button) may split a label across nested spans, so plain getByText
 * (which only reads direct text nodes) can miss them.
 */
function getByShallowText(text: string | RegExp) {
  const matches = (t: string) =>
    typeof text === 'string' ? t === text : text.test(t)
  return screen.getByText((content, element) => {
    if (!element || !matches(element.textContent ?? '')) return false
    return !Array.from(element.children).some((child) => matches(child.textContent ?? ''))
  })
}

describe('AiTranslateModal', () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    activeLang: 'en',
    aiStatus: {
      configured: true,
      provider: 'OpenAI',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
    },
    targetAiLang: 'th',
    setTargetAiLang: vi.fn(),
    translating: false,
    onTranslate: vi.fn(),
    existingLanguages: ['en'],
  }

  it('renders nothing when isOpen is false', () => {
    const { container } = render(<AiTranslateModal {...defaultProps} isOpen={false} />)
    expect(container.firstChild).toBeNull()
  })

  it('renders active source language info and AI status badge', () => {
    render(<AiTranslateModal {...defaultProps} />)
    expect(screen.getByText('AI Auto-Translate')).toBeInTheDocument()
    expect(screen.getByText(/Translate from/i)).toBeInTheDocument()
    expect(screen.getAllByText(/English \(EN\)/i).length).toBeGreaterThanOrEqual(1)
    // Status is a Badge whose label may be split across nested spans
    expect(getByShallowText(/OpenAI: gpt-4o-mini/i)).toBeInTheDocument()
  })

  it('automatically suggests counterpart Thai (th) when source is English (en)', () => {
    const setTargetAiLang = vi.fn()
    render(
      <AiTranslateModal
        {...defaultProps}
        activeLang="en"
        targetAiLang=""
        setTargetAiLang={setTargetAiLang}
      />
    )
    expect(setTargetAiLang).toHaveBeenCalledWith('th')
  })

  it('automatically suggests counterpart English (en) when source is Thai (th)', () => {
    const setTargetAiLang = vi.fn()
    render(
      <AiTranslateModal
        {...defaultProps}
        activeLang="th"
        targetAiLang=""
        setTargetAiLang={setTargetAiLang}
      />
    )
    expect(setTargetAiLang).toHaveBeenCalledWith('en')
  })

  it('disables the active source language option with Source label', () => {
    render(<AiTranslateModal {...defaultProps} activeLang="en" />)
    const enButton = screen.getByRole('button', { name: /English/i })
    expect(enButton).toBeDisabled()
    expect(screen.getByText('Source')).toBeInTheDocument()
  })

  it('triggers onTranslate when translate action button is clicked', () => {
    const onTranslate = vi.fn()
    render(<AiTranslateModal {...defaultProps} onTranslate={onTranslate} />)

    const translateButton = screen.getByRole('button', { name: /Translate to Thai/i })
    // Astryx disables via aria-disabled instead of native disabled.
    expect(translateButton).not.toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(translateButton)
    expect(onTranslate).toHaveBeenCalledTimes(1)
  })

  it('disables action button while translating is in progress', () => {
    render(<AiTranslateModal {...defaultProps} translating={true} />)
    expect(getByShallowText(/Translating into Thai\.\.\./i)).toBeInTheDocument()
    const translateButton = screen.getByRole('button', { name: /Translating into Thai.../i })
    expect(translateButton).toHaveAttribute('aria-disabled', 'true')
  })

  it('triggers onClose when Cancel is clicked', () => {
    const onClose = vi.fn()
    render(<AiTranslateModal {...defaultProps} onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
