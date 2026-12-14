import React, { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type TranslationPreview } from '@/lib/api'
import type { AiStatus, PostVariant } from '@/lib/types'
import AiTranslateModal from './AiTranslateModal'

const generatedPreview: TranslationPreview = {
  sourceLanguage: 'en',
  targetLanguage: 'th',
  sourceVersion: { updatedAt: '2026-12-12T00:00:00Z', draftRevision: 'source-v1' },
  title: 'Generated translation',
  slug: 'generated-translation',
  subtitle: 'Translated display subtitle',
  contentHtml: '<p>Generated paragraph</p><table><tbody><tr><td colspan="2"><a href="/table-source"><strong>Cell copy</strong></a></td></tr></tbody></table>',
}

const aiStatus: AiStatus = {
  configured: true,
  provider: 'OpenAI',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
}

function jsonResponse(value: unknown) {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

function TranslationReviewFlow() {
  const [isOpen, setIsOpen] = useState(true)
  const [preview, setPreview] = useState<TranslationPreview | null>(null)
  const [appliedVariant, setAppliedVariant] = useState<PostVariant | null>(null)

  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)}>Open translation review</button>
      <button
        type="button"
        onClick={() => {
          setPreview(generatedPreview)
          setIsOpen(true)
        }}
      >
        Generate translation
      </button>
      {appliedVariant && (
        <button
          type="button"
          onClick={() => {
            setPreview({
              ...generatedPreview,
              targetLanguage: appliedVariant.languageCode,
              title: appliedVariant.title,
              slug: appliedVariant.slug,
              subtitle: appliedVariant.subtitle,
              description: appliedVariant.description,
              contentHtml: appliedVariant.contentHtml,
            })
            setIsOpen(true)
          }}
        >
          Reopen applied translation
        </button>
      )}
      <AiTranslateModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        activeLang="en"
        aiStatus={aiStatus}
        targetAiLang="th"
        setTargetAiLang={() => {}}
        translating={false}
        onTranslate={() => {
          void api.ai.translate(4, 9, {
            sourceLanguage: 'en',
            targetLanguage: 'th',
            sourceVersion: generatedPreview.sourceVersion,
          }).then(setPreview)
        }}
        preview={preview}
        source={{
          languageCode: 'en',
          title: 'Original source title',
          subtitle: 'Original source subtitle',
          slug: 'original-source',
          description: 'Original source description',
          contentHtml: '<p>Original source paragraph</p>',
        }}
        onChangePreview={setPreview}
        onSavePreview={async () => {
          if (!preview) return
          const variant = await api.ai.saveTranslation(4, 9, preview)
          setAppliedVariant(variant)
          setPreview(null)
          setIsOpen(false)
        }}
      />
    </>
  )
}

describe('AiTranslateModal editor integration', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('generates a preview, applies edited prose through TipTap, and reopens the saved table unchanged', async () => {
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/ai/translate')) {
        return jsonResponse(generatedPreview)
      }
      if (url.endsWith('/ai/translate/apply')) {
        const submitted = JSON.parse(String(init?.body)) as TranslationPreview
        const applied: PostVariant = {
          id: 31,
          postId: 9,
          languageCode: submitted.targetLanguage,
          slug: submitted.slug,
          title: submitted.title,
          subtitle: submitted.subtitle ?? null,
          description: submitted.description ?? null,
          contentJson: submitted.contentJson ?? '{}',
          contentHtml: submitted.contentHtml,
          status: 'DRAFT',
          publishedAt: null,
          scheduledAt: null,
          updatedAt: '2026-12-12T00:01:00Z',
        }
        return jsonResponse(applied)
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<TranslationReviewFlow />)

    fireEvent.click(screen.getByRole('button', { name: 'Translate to Thai' }))
    const sourceFrame = await screen.findByTitle('English source article')
    expect(sourceFrame.getAttribute('srcdoc')).toContain('Original source paragraph')
    expect(screen.getByText(/Source version used: private draft revision source-v1/)).toBeInTheDocument()
    const editor = await screen.findByRole('textbox', { name: 'เนื้อหาบทความ' })
    await waitFor(() => expect(editor.querySelector('table')).not.toBeNull())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save as draft' })).toBeEnabled())

    const paragraph = editor.querySelector('p')
    expect(paragraph).not.toBeNull()
    paragraph!.textContent = 'Edited translation paragraph'
    fireEvent.input(editor, { inputType: 'insertText', data: ' ' })

    await waitFor(() => expect(editor).toHaveTextContent('Edited translation paragraph'))
    fireEvent.click(screen.getByRole('button', { name: 'Save as draft' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    const submitted = JSON.parse(String(fetchMock.mock.calls[1][1]?.body)) as TranslationPreview
    expect(submitted.contentHtml).toContain('Edited translation paragraph')
    expect(submitted.contentHtml).toContain('colspan="2"')
    expect(submitted.contentHtml).toContain('href="/table-source"')
    expect(submitted.contentHtml).toContain('<td colspan="2"><p>')
    expect(JSON.parse(submitted.contentJson ?? '{}')).toMatchObject({ type: 'doc' })

    fireEvent.click(await screen.findByRole('button', { name: 'Reopen applied translation' }))
    const reopenedEditor = await screen.findByRole('textbox', { name: 'เนื้อหาบทความ' })

    expect(reopenedEditor).toHaveTextContent('Edited translation paragraph')
    expect(reopenedEditor.querySelector('td')).toHaveAttribute('colspan', '2')
    expect(reopenedEditor.querySelector('a')).toHaveAttribute('href', '/table-source')
    expect(reopenedEditor.querySelector('a strong')).toHaveTextContent('Cell copy')
  })
})
