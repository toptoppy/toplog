import type { Metadata } from 'next'
import { Anuphan, IBM_Plex_Mono } from 'next/font/google'
import './globals.css'
import { AuthProvider } from '@/lib/auth-context'
import { Providers } from './providers'

const anuphan = Anuphan({ subsets: ['latin', 'thai'], variable: '--console-sans' })
const plexMono = IBM_Plex_Mono({ subsets: ['latin'], weight: '400', variable: '--console-mono' })

export const metadata: Metadata = {
  title: 'TopLog Studio',
  description: 'High-performance multi-tenant blogging platform studio',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" data-astryx-theme="neutral" data-theme="light" className={`${anuphan.variable} ${plexMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-console-paper text-console-ink font-sans">
        <Providers>
          <AuthProvider>{children}</AuthProvider>
        </Providers>
      </body>
    </html>
  )
}
