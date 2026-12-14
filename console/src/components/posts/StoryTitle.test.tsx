import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import StoryTitle from './StoryTitle'

describe('StoryTitle', () => {
  it('edits an optional display subtitle separately from the SEO description', () => {
    const onSubtitleChange = vi.fn()
    render(
      <StoryTitle
        title="A story"
        subtitle=""
        languageCode="en"
        preview={false}
        onChange={() => undefined}
        onSubtitleChange={onSubtitleChange}
      />,
    )

    const subtitle = screen.getByRole('textbox', { name: 'Display subtitle' })
    fireEvent.change(subtitle, { target: { value: 'A distinct display subtitle' } })

    expect(onSubtitleChange).toHaveBeenCalledWith('A distinct display subtitle')
    expect(screen.getByText('Shown beneath the title. SEO description is managed in Post settings.')).toBeInTheDocument()
  })

  it('shows the subtitle beneath the title in preview mode', () => {
    render(
      <StoryTitle
        title="A story"
        subtitle="A distinct display subtitle"
        languageCode="en"
        preview
        onChange={() => undefined}
        onSubtitleChange={() => undefined}
      />,
    )

    const title = screen.getByRole('heading', { name: 'A story' })
    const subtitle = screen.getByText('A distinct display subtitle')
    expect(title.compareDocumentPosition(subtitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
