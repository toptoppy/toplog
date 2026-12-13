import React from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import ThaiTranslationChecklist from './ThaiTranslationChecklist'

function getByShallowText(text: string) {
  return screen.getByText((content, element) => {
    if (!element || element.textContent !== text) return false
    return !Array.from(element.children).some((child) => child.textContent === text)
  })
}

const completeProps = {
  languageCode: 'th',
  title: 'สวัสดีชาวโลก',
  slug: 'sawasdee',
  description: 'คำอธิบายภาษาไทย',
  bodyHtml: `<p>${'ภาษาไทย'.repeat(100)}</p>`,
  tagCount: 2,
  seriesOrder: 4,
  counterpartTitle: 'Hello world',
}

describe('ThaiTranslationChecklist', () => {
  it('lists every Thai publishing check and reports a complete translation', () => {
    render(<ThaiTranslationChecklist {...completeProps} />)

    expect(screen.getByRole('heading', { name: 'Thai translation checklist' })).toHaveClass('text-sm')
    expect(screen.getByText(/Advisory only — publishing is never blocked/)).toHaveClass('text-sm')
    expect(screen.getByText('Title translated')).toHaveClass('text-sm')
    expect(screen.getByText('Series order 4 is shared by every language variant.')).toHaveClass('text-sm', 'leading-snug')
    for (const label of [
      'Title translated',
      'Slug set',
      'Description',
      'Body copy',
      'Language code',
      'Tags reviewed',
      'Series and order',
      'OG text',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    expect(getByShallowText('8/8 ready')).toBeInTheDocument()
    expect(screen.getByText('Series order 4 is shared by every language variant.')).toBeInTheDocument()
  })

  it('keeps failing rows advisory when the Thai variant is incomplete', () => {
    render(
      <ThaiTranslationChecklist
        {...completeProps}
        title="Hello world"
        description=""
        bodyHtml="<p>สั้น</p>"
      />
    )

    expect(getByShallowText('4/8 ready')).toBeInTheDocument()
    expect(screen.getByText(/Matches the English title after normalization/)).toBeInTheDocument()
    expect(screen.getByText(/Add a Thai description/)).toBeInTheDocument()
    expect(screen.getByText(/review threshold 500/)).toBeInTheDocument()
    expect(screen.getByText(/Advisory only/)).toBeInTheDocument()
  })
})
