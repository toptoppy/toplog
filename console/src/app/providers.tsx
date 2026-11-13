'use client'

import Link from 'next/link'
import { Theme } from '@astryxdesign/core/theme'
import { LinkProvider } from '@astryxdesign/core/Link'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'

/**
 * Astryx design-system providers: theme tokens + Next.js Link integration
 * for all Astryx link-capable components (Button href, Link, etc.).
 */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Theme theme={neutralTheme}>
      <LinkProvider component={Link}>{children}</LinkProvider>
    </Theme>
  )
}
