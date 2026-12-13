import React from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import ScheduledSlugConflictNotice from './ScheduledSlugConflictNotice'

describe('ScheduledSlugConflictNotice', () => {
  it('explains the publishing block and links editors to each conflicting variant', () => {
    render(
      <ScheduledSlugConflictNotice
        blogId={7}
        conflicts={[{
          slug: 'shared-url',
          claims: [
            { postId: 11, languageCode: 'en', title: 'Live story', slug: 'shared-url', status: 'PUBLISHED' },
            { postId: 12, languageCode: 'th', title: 'Scheduled story', slug: 'shared-url', status: 'SCHEDULED' },
          ],
        }]}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Action needed: scheduled stories have conflicting URLs' })).toBeInTheDocument()
    expect(screen.getByText(/will stay unpublished until each URL is unique/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Live story (EN, published)' })).toHaveAttribute(
      'href', '/blogs/7/posts/11?lang=en',
    )
    expect(screen.getByRole('link', { name: 'Scheduled story (TH, scheduled)' })).toHaveAttribute(
      'href', '/blogs/7/posts/12?lang=th',
    )
  })
})
