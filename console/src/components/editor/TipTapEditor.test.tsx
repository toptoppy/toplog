import React from 'react'
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import TipTapEditor from './TipTapEditor'

vi.mock('./ArticlePreview', () => ({
  default: ({ html }: { html: string }) => <pre data-testid="article-preview">{html}</pre>,
}))

it('keeps preview-only heading and code decorations out of persisted editor HTML', async () => {
  const onChange = vi.fn()
  const onInitialContent = vi.fn()
  const { container } = render(
    <TipTapEditor
      content={'<h2>Intro</h2><pre><code class="language-kotlin">val count = 1</code></pre>'}
      onChange={onChange}
      onInitialContent={onInitialContent}
    />,
  )

  await waitFor(() => expect(onInitialContent).toHaveBeenCalledOnce())
  expect(onInitialContent.mock.calls[0][0]).toContain('<h2>Intro</h2>')
  expect(onInitialContent.mock.calls[0][0]).not.toContain('heading-0-intro')
  expect(onInitialContent.mock.calls[0][0]).not.toContain('hljs-')

  const editor = container.querySelector<HTMLElement>('[contenteditable="true"]')
  expect(editor).not.toBeNull()
  act(() => {
    editor!.innerHTML = '<h2>Intro</h2><p>Updated prose</p><pre><code class="language-kotlin">val count = 1</code></pre>'
    fireEvent.input(editor!, { inputType: 'insertText', data: 'Updated prose' })
  })

  await waitFor(() => expect(onChange).toHaveBeenCalled())
  const savedHtml = onChange.mock.calls.at(-1)?.[0] as string
  expect(savedHtml).toContain('Updated prose')
  expect(savedHtml).not.toContain('heading-0-intro')
  expect(savedHtml).not.toContain('hljs-')
})
