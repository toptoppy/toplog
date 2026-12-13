import Link from 'next/link'
import type { ScheduledSlugConflict } from '@/lib/scheduled-slug-conflicts'

export default function ScheduledSlugConflictNotice({
  blogId,
  conflicts,
}: {
  blogId: number
  conflicts: ScheduledSlugConflict[]
}) {
  if (conflicts.length === 0) return null

  return (
    <section
      aria-labelledby="scheduled-slug-conflicts-title"
      className="space-y-3 rounded-element border border-console-accent bg-console-selection p-4 text-sm text-console-ink"
    >
      <div>
        <h2 id="scheduled-slug-conflicts-title" className="font-semibold">
          Action needed: scheduled stories have conflicting URLs
        </h2>
        <p className="mt-1">
          Scheduled stories in these groups will stay unpublished until each URL is unique. Open a story to change its
          URL in Publish Review, or revert a schedule to a draft.
        </p>
      </div>
      <ul className="space-y-3">
        {conflicts.map(conflict => (
          <li key={conflict.slug} className="min-w-0">
            <p className="break-all font-mono font-medium">/{conflict.slug}</p>
            <ul className="mt-1 space-y-1 pl-4">
              {conflict.claims.map(claim => (
                <li key={`${claim.postId}:${claim.languageCode}`}>
                  <Link
                    className="break-words underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-console-focus"
                    href={`/blogs/${blogId}/posts/${claim.postId}?lang=${encodeURIComponent(claim.languageCode)}`}
                  >
                    {claim.title || 'Untitled story'} ({claim.languageCode.toUpperCase()}, {claim.status.toLowerCase()})
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  )
}
