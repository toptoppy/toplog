'use client'

import Link from 'next/link'
import { Theme } from '@astryxdesign/core/theme'
import { LinkProvider } from '@astryxdesign/core/Link'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'
import { ConsoleThemeProvider, useConsoleTheme } from '@/components/theme/ConsoleThemeProvider'

/**
 * Astryx design-system providers: theme tokens + Next.js Link integration
 * for all Astryx link-capable components (Button href, Link, etc.).
 */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ConsoleThemeProvider>
      <StudioTheme>{children}</StudioTheme>
    </ConsoleThemeProvider>
  )
}

function StudioTheme({ children }: { children: React.ReactNode }) {
  const { mode } = useConsoleTheme()

  return (
    <Theme theme={neutralTheme} mode={mode}>
      <LinkProvider component={Link}>{children}</LinkProvider>
    </Theme>
  )
}
