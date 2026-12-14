import React, { useRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import PostRevisionsModal from './PostRevisionsModal'
import type { PostRevision, StudioDraftContent } from '@/lib/types'
import { useFocusReturn } from '@/lib/use-focus-return'

const currentDraft: StudioDraftContent = {
  title: 'Current draft',
  slug: 'current-draft',
  description: 'Current description',
  contentJson: '{}',
  contentHtml: '<p>Current working copy</p>',
}

const revisions: PostRevision[] = [{
  id: 17,
  postVariantId: 3,
  title: 'Earlier snapshot',
  slug: 'earlier-snapshot',
  contentHtml: '<p>Earlier saved copy</p>',
  contentJson: '{}',
  description: 'Earlier description',
  status: 'DRAFT',
  createdByUserId: 1,
  createdAt: '2026-12-12T12:00:00Z',
  wordCount: 3,
}]

const props = {
  isOpen: true,
  onClose: vi.fn(),
  activeLang: 'en',
  loadingRevisions: false,
  loadError: '',
  onRetry: vi.fn(),
  revisions,
  selectedRevision: revisions[0],
  setSelectedRevision: vi.fn(),
  restoringRevision: false,
  currentDraft,
  onRestore: vi.fn(),
}

describe('PostRevisionsModal', () => {
  it('uses keyboard-focusable snapshot controls and compares against the current draft', () => {
    const unsafeHtml = '<p>Current working copy</p><img src=x onerror="alert(document.cookie)">'
    render(<PostRevisionsModal {...props} currentDraft={{ ...currentDraft, contentHtml: unsafeHtml }} />)

    expect(screen.getByRole('button', { name: /Earlier snapshot/ }).tagName).toBe('BUTTON')
    fireEvent.click(screen.getByRole('radio', { name: 'Compare draft' }))

    expect(screen.getByRole('region', { name: 'Snapshot #17' })).toHaveTextContent('Snapshot #17')
    expect(screen.getByRole('region', { name: 'Current draft' })).toHaveTextContent('Current draft')
    const previews = screen.getAllByTitle(/content preview/)
    expect(previews).toHaveLength(2)
    for (const preview of previews) {
      expect(preview.tagName).toBe('IFRAME')
      expect(preview).toHaveAttribute('sandbox', '')
      expect(preview).toHaveAttribute('referrerpolicy', 'no-referrer')
    }
    expect(previews[1].getAttribute('srcdoc')).toContain('onerror="alert(document.cookie)"')
  })

  it('sandboxes HTML shown in the single-snapshot preview too', () => {
    render(<PostRevisionsModal {...props} />)

    const preview = screen.getByTitle('Snapshot #17 content preview')
    expect(preview).toHaveAttribute('sandbox', '')
    expect(preview.getAttribute('srcdoc')).toContain('Earlier saved copy')
    expect(screen.queryByText('Earlier saved copy')).not.toBeInTheDocument()
  })

  it('offers retry on failure and reserves the empty message for successful empty loads', () => {
    const onRetry = vi.fn()
    const { rerender } = render(<PostRevisionsModal {...props} onRetry={onRetry} loadError="Service unavailable" />)
    expect(screen.getByRole('alert')).toHaveTextContent('Service unavailable')
    expect(screen.queryByRole('button', { name: /Earlier snapshot/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Restore This Snapshot' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.queryByText(/No historical snapshots/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetry).toHaveBeenCalledOnce()
    rerender(<PostRevisionsModal {...props} revisions={[]} selectedRevision={null} />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText(/No historical snapshots/)).toBeInTheDocument()
  })

  it('keeps keyboard focus on the snapshot region when Retry replaces the error with loading', () => {
    const onRetry = vi.fn()
    const { rerender } = render(
      <PostRevisionsModal {...props} onRetry={onRetry} loadError="Service unavailable" />,
    )
    const firstRetry = screen.getByRole('button', { name: 'Retry' })
    firstRetry.focus()
    expect(firstRetry).toHaveFocus()
    fireEvent.click(firstRetry)
    const snapshotRegion = screen.getByRole('region', { name: 'Saved snapshots' })

    expect(snapshotRegion).toHaveFocus()
    rerender(
      <PostRevisionsModal
        {...props}
        loadingRevisions
        loadError=""
        revisions={[]}
        selectedRevision={null}
        onRetry={onRetry}
      />,
    )
    expect(snapshotRegion).toHaveFocus()

    rerender(
      <PostRevisionsModal
        {...props}
        loadError="The request timed out"
        onRetry={onRetry}
      />,
    )
    expect(snapshotRegion).toHaveFocus()
    const secondRetry = screen.getByRole('button', { name: 'Retry' })
    secondRetry.focus()
    expect(secondRetry).toHaveFocus()
    fireEvent.click(secondRetry)
    expect(onRetry).toHaveBeenCalledTimes(2)
    expect(snapshotRegion).toHaveFocus()

    rerender(
      <PostRevisionsModal
        {...props}
        loadingRevisions={false}
        loadError=""
        revisions={revisions}
        selectedRevision={revisions[0]}
        onRetry={onRetry}
      />,
    )
    expect(snapshotRegion).toHaveFocus()
  })

  it('returns focus to Tools after closing History', () => {
    function HistoryFocusHarness() {
      const [isOpen, setIsOpen] = useState(false)
      const toolsRef = useRef<HTMLElement>(null)
      useFocusReturn(isOpen, toolsRef)

      return (
        <>
          <details open onClick={event => {
            if ((event.target as Element).closest('button, a')) event.currentTarget.open = false
          }}>
            <summary ref={toolsRef}>Tools</summary>
            <button type="button" onClick={() => setIsOpen(true)}>History</button>
          </details>
          <PostRevisionsModal {...props} isOpen={isOpen} onClose={() => setIsOpen(false)} />
        </>
      )
    }

    render(<HistoryFocusHarness />)
    const tools = screen.getByText('Tools')
    fireEvent.click(screen.getByRole('button', { name: 'History' }))
    expect(screen.getByRole('heading', { name: 'Version History' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('heading', { name: 'Version History' })).not.toBeInTheDocument()
    expect(tools).toHaveFocus()
  })
})
