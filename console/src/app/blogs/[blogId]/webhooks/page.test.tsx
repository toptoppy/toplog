import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import WebhooksPage from './page'

vi.mock('next/navigation', () => ({ useParams: () => ({ blogId: '7' }) }))
vi.mock('@/lib/api', () => ({ api: { webhooks: { list: vi.fn(), test: vi.fn() } } }))

it('reports an unconfigured production receiver as a failed Test Ping', async () => {
  vi.mocked(api.webhooks.list).mockResolvedValue([{
    id: 3, blogId: 7, url: 'https://fixture.example/api/webhooks/toplog', secret: 'test-fixture',
    events: ['post.published'], isActive: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  }])
  vi.mocked(api.webhooks.test).mockResolvedValue({ success: false, statusCode: 503, durationMs: 12, errorMessage: null })
  render(<WebhooksPage />)
  fireEvent.click(await screen.findByRole('button', { name: 'Test Ping' }))
  expect(await screen.findByText('Test Ping Failed')).toBeVisible()
  expect(screen.getByText(/HTTP 503/)).toBeVisible()
  expect(screen.queryByText('Test Ping Delivered')).not.toBeInTheDocument()
  expect(api.webhooks.test).toHaveBeenCalledWith(7, 3)
})
