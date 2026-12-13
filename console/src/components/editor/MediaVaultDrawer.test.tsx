import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import MediaVaultDrawer from './MediaVaultDrawer'
import { api } from '@/lib/api'

vi.mock('@/lib/api', () => ({
  api: {
    media: {
      list: vi.fn(),
      upload: vi.fn(),
    },
  },
}))

describe('MediaVaultDrawer', () => {
  const mockMedia = [
    { filename: 'hero-banner.png', url: 'https://cdn.example.com/hero.png', sizeBytes: 153600 },
    { filename: 'architecture.svg', url: 'https://cdn.example.com/arch.svg', sizeBytes: 24500 },
    { filename: 'document.pdf', url: 'https://cdn.example.com/doc.pdf', sizeBytes: 500000 }, // Non-image, should be filtered out
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.media.list).mockResolvedValue(mockMedia as any)
  })

  it('does not render when isOpen is false', () => {
    const { container } = render(
      <MediaVaultDrawer
        isOpen={false}
        onClose={vi.fn()}
        blogId={1}
        onInsertImage={vi.fn()}
      />
    )
    expect(container.firstChild).toBeNull()
  })

  it('loads and displays image media items when opened', async () => {
    render(
      <MediaVaultDrawer
        isOpen={true}
        onClose={vi.fn()}
        blogId={1}
        onInsertImage={vi.fn()}
      />
    )

    expect(screen.getByText('Media Vault')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('hero-banner.png')).toBeInTheDocument()
      expect(screen.getByText('architecture.svg')).toBeInTheDocument()
    })

    // Non-image pdf should be filtered out
    expect(screen.queryByText('document.pdf')).toBeNull()
  })

  it('requires alt text or decorative intent before inserting a library image', async () => {
    const onInsertImage = vi.fn()
    const onClose = vi.fn()

    render(
      <MediaVaultDrawer
        isOpen={true}
        onClose={onClose}
        blogId={1}
        onInsertImage={onInsertImage}
      />
    )

    await waitFor(() => {
      expect(screen.getByText('hero-banner.png')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Select hero-banner.png' }))
    fireEvent.click(screen.getByRole('button', { name: 'Insert image' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Describe the image or mark it as decorative.')
    expect(onInsertImage).not.toHaveBeenCalled()
    fireEvent.change(screen.getByRole('textbox', { name: /alt text/i }), { target: { value: 'Mountain at dawn' } })
    fireEvent.click(screen.getByRole('button', { name: 'Insert image' }))

    expect(onInsertImage).toHaveBeenCalledWith('https://cdn.example.com/hero.png', 'Mountain at dawn')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('filters media items by search query', async () => {
    render(
      <MediaVaultDrawer
        isOpen={true}
        onClose={vi.fn()}
        blogId={1}
        onInsertImage={vi.fn()}
      />
    )

    await waitFor(() => {
      expect(screen.getByText('hero-banner.png')).toBeInTheDocument()
      expect(screen.getByText('architecture.svg')).toBeInTheDocument()
    })

    const searchInput = screen.getByRole('searchbox', { name: 'Search images in Media Vault' })
    fireEvent.change(searchInput, { target: { value: 'arch' } })

    expect(screen.queryByText('hero-banner.png')).toBeNull()
    expect(screen.getByText('architecture.svg')).toBeInTheDocument()
  })

  it('keeps the chosen image and alt choice after an upload failure so it can be retried', async () => {
    vi.mocked(api.media.upload)
      .mockRejectedValueOnce(new Error('Upload unavailable'))
      .mockResolvedValueOnce({ url: '/uploads/mountain.png' })
    const onInsertImage = vi.fn()
    const { container } = render(<MediaVaultDrawer isOpen blogId={1} onClose={vi.fn()} onInsertImage={onInsertImage} />)
    await screen.findByText('hero-banner.png')
    const file = new File(['image'], 'mountain.png', { type: 'image/png' })
    fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [file] } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Decorative image' }))
    fireEvent.click(screen.getByRole('button', { name: 'Insert image' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Upload unavailable')
    expect(onInsertImage).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Insert image' }))
    await waitFor(() => expect(onInsertImage).toHaveBeenCalledWith('/uploads/mountain.png', ''))
    expect(api.media.upload).toHaveBeenNthCalledWith(2, 1, file)
  })
})
