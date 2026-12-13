import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import AiTagPicker from './AiTagPicker'

vi.mock('@/lib/api', () => ({
  api: { tags: { list: vi.fn() }, ai: { suggestTags: vi.fn() } },
}))

it('merges AI tags with manual selections and leaves saving to the editor', async () => {
  const tags = [
    { id: 1, blogId: 1, name: 'Manual tag', slug: 'manual-tag' },
    { id: 2, blogId: 1, name: 'Kotlin', slug: 'kotlin' },
    { id: 3, blogId: 1, name: 'Testing', slug: 'testing' },
  ]
  vi.mocked(api.tags.list).mockResolvedValue(tags)
  vi.mocked(api.ai.suggestTags).mockResolvedValue({ tagIds: [1, 2, 3], newTags: ['Drafting'] })
  const onApply = vi.fn()
  render(<AiTagPicker blogId={1} postId={1} selected={[1]} onApply={onApply} canManageTags provider={{
    configured: true, provider: 'Test provider', model: 'fixture', baseUrl: 'https://provider.example',
  }} draft={{ title: 'เรื่องทดสอบ', description: '', contentHtml: '<p>ตัวอย่าง</p>', languageCode: 'th' }} />)

  expect(await screen.findByRole('checkbox', { name: 'Manual tag' })).toBeChecked()
  fireEvent.click(screen.getByRole('button', { name: 'Auto-tag with AI' }))
  expect(await screen.findByRole('button', { name: 'Create tag: Drafting' })).toBeInTheDocument()
  expect(screen.getByRole('checkbox', { name: 'Kotlin' })).toBeChecked()
  expect(onApply).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Testing' }))
  fireEvent.click(screen.getByRole('button', { name: 'Apply tags to draft' }))
  expect(onApply).toHaveBeenCalledWith([1, 2], tags)
})

it('allows authors to select existing tags without creating publication-wide tags', async () => {
  const tags = [{ id: 1, blogId: 1, name: 'Manual tag', slug: 'manual-tag' }]
  vi.mocked(api.tags.list).mockResolvedValue(tags)
  vi.mocked(api.ai.suggestTags).mockResolvedValue({ tagIds: [1], newTags: ['Drafting'] })

  render(<AiTagPicker blogId={1} postId={1} selected={[]} onApply={vi.fn()} canManageTags={false}
    provider={{ configured: true, provider: 'Test provider', model: 'fixture', baseUrl: 'https://provider.example' }}
    draft={{ title: 'Story', description: '', contentHtml: '<p>Words</p>', languageCode: 'en' }} />)

  expect(await screen.findByRole('checkbox', { name: 'Manual tag' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Auto-tag with AI' }))
  expect(await screen.findByRole('checkbox', { name: 'Manual tag' })).toBeChecked()
  expect(screen.queryByRole('button', { name: 'Create tag: Drafting' })).not.toBeInTheDocument()
})
