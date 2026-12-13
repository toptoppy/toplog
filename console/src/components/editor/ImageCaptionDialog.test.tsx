import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ImageCaptionDialog from './ImageCaptionDialog'

describe('ImageCaptionDialog', () => {
  it('requires alternative text unless the image is marked decorative', () => {
    const onSave = vi.fn(() => true)
    render(
      <ImageCaptionDialog
        initialCaption="Trail map"
        initialAlt=""
        thai={false}
        onSave={onSave}
        onClose={vi.fn()}
      />,
    )

    const altInput = screen.getByLabelText('Image description (alt text)')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Decorative image' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save caption' }))

    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Describe the image or mark it as decorative.')
    expect(altInput).toHaveFocus()
    expect(altInput).toHaveAttribute('aria-invalid', 'true')

    fireEvent.change(altInput, { target: { value: 'A trail map with three routes' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save caption' }))

    expect(onSave).toHaveBeenCalledWith('Trail map', 'A trail map with three routes')
  })

  it('saves an empty alternative text when the image is decorative', () => {
    const onSave = vi.fn(() => true)
    render(
      <ImageCaptionDialog
        initialCaption=""
        initialAlt=""
        thai={false}
        onSave={onSave}
        onClose={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Save caption' }))

    expect(onSave).toHaveBeenCalledExactlyOnceWith('', '')
  })
})
