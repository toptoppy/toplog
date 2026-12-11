'use client'

import React, { createContext, useContext, useEffect, useState } from 'react'

export const CONSOLE_THEMES = {
  'field-guide': {
    label: 'Field Guide',
    paper: '#f7f5f0',
    panel: '#fffefa',
    ink: '#181a18',
    muted: '#5c615c',
    line: '#dcd7ca',
    controlBorder: '#76786d',
    brand: '#a83b16',
    selection: '#efece4',
  },
  'teal-tangerine': {
    label: 'Teal Tangerine',
    paper: '#f2f8f5',
    panel: '#fffefa',
    ink: '#184439',
    muted: '#34554c',
    line: '#b8cdc5',
    controlBorder: '#56766c',
    brand: '#245548',
    selection: '#e4f1ed',
  },
  'ink-pistachio': {
    label: 'Ink Pistachio',
    paper: '#f5f6fc',
    panel: '#fffefa',
    ink: '#232d52',
    muted: '#485578',
    line: '#bcc5e1',
    controlBorder: '#626e92',
    brand: '#354571',
    selection: '#e9edf9',
  },
  'plum-sky': {
    label: 'Plum Sky',
    paper: '#fcf5f7',
    panel: '#fffefa',
    ink: '#482638',
    muted: '#694659',
    line: '#dbc2ce',
    controlBorder: '#865e73',
    brand: '#703c58',
    selection: '#f7e9ef',
  },
  'latte-cornflower': {
    label: 'Latte Cornflower',
    paper: '#fbf4ea',
    panel: '#fffefa',
    ink: '#39291f',
    muted: '#594538',
    line: '#d9c5b1',
    controlBorder: '#80664f',
    brand: '#644731',
    selection: '#f2e7da',
  },
  'lemon-violet': {
    label: 'Lemon Violet',
    paper: '#fdfae9',
    panel: '#fffefa',
    ink: '#383212',
    muted: '#5b502e',
    line: '#ded4a4',
    controlBorder: '#75673b',
    brand: '#5d4c20',
    selection: '#f8f1d2',
  },
  'wolfs-ledger': {
    label: "Wolf's Ledger",
    special: true,
    paper: '#f2e9d7',
    panel: '#fffaf1',
    ink: '#2b221d',
    muted: '#625347',
    line: '#cdbca2',
    controlBorder: '#806956',
    brand: '#712b3e',
    selection: '#e8dbc4',
  },
  'night-trail': {
    label: 'Night Trail',
    dark: true,
    paper: '#121413',
    panel: '#1a1d1b',
    ink: '#eceae4',
    muted: '#b6bcb6',
    line: '#343a36',
    controlBorder: '#777f78',
    brand: '#ff9a70',
    selection: '#28352d',
  },
  'night-mint': {
    label: 'Night Mint',
    dark: true,
    paper: '#181520',
    panel: '#241e30',
    ink: '#f2edf8',
    muted: '#c3b8cf',
    line: '#4b405b',
    controlBorder: '#8c7da0',
    brand: '#a2e5ae',
    selection: '#302740',
  },
  bf6: {
    label: 'BF6',
    dark: true,
    special: true,
    paper: '#151b20',
    panel: '#202a32',
    ink: '#eef3f6',
    muted: '#b1bec8',
    line: '#384650',
    controlBorder: '#8294a1',
    brand: '#ff8959',
    selection: '#303c45',
  },
} as const

export type ConsoleThemeId = keyof typeof CONSOLE_THEMES
export type ConsoleTheme = ConsoleThemeId | 'system'
type ConsoleColorMode = 'light' | 'dark'

interface ConsoleThemeContextValue {
  theme: ConsoleTheme
  palette: ConsoleThemeId
  mode: ConsoleColorMode
  setTheme: (theme: ConsoleTheme) => void
}

const STORAGE_KEY = 'toplog-console-theme'
const MODE_STORAGE_KEY = 'toplog-console-mode'
const DARK_QUERY = '(prefers-color-scheme: dark)'
const ConsoleThemeContext = createContext<ConsoleThemeContextValue | null>(null)

function isConsoleTheme(value: string | null): value is ConsoleThemeId {
  return value !== null && Object.hasOwn(CONSOLE_THEMES, value)
}

function applyTheme(themeId: ConsoleThemeId, mode: ConsoleColorMode) {
  const theme = CONSOLE_THEMES[themeId]
  const root = document.documentElement
  const tokens: Record<string, string> = {
    '--console-paper': theme.paper,
    '--console-panel': theme.panel,
    '--console-ink': theme.ink,
    '--console-muted': theme.muted,
    '--console-line': theme.line,
    '--console-control-border': theme.controlBorder,
    '--console-accent': theme.brand,
    '--console-selection': theme.selection,
    '--astryx-canvas': theme.paper,
    '--astryx-card': theme.panel,
    '--astryx-border': theme.line,
    '--color-background-card': theme.panel,
    '--color-background-popover': theme.panel,
    '--color-border': theme.line,
    '--color-text-secondary': theme.muted,
  }

  for (const [name, value] of Object.entries(tokens)) {
    root.style.setProperty(name, value)
  }
  root.dataset.consoleTheme = themeId
  root.dataset.consoleMode = mode
  root.dataset.theme = mode
  root.style.colorScheme = mode
}

export function ConsoleThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ConsoleTheme>('field-guide')
  const [systemDark, setSystemDark] = useState(false)
  const palette = theme === 'system' ? (systemDark ? 'night-trail' : 'field-guide') : theme
  const mode = 'dark' in CONSOLE_THEMES[palette] ? 'dark' : 'light'

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY)
      const legacyMode = window.localStorage.getItem(MODE_STORAGE_KEY)
      if (legacyMode === 'dark') setThemeState('night-trail')
      else if (stored === 'system' || isConsoleTheme(stored)) setThemeState(stored)
      else if (legacyMode !== 'light') setThemeState('system')
    } catch {
      // Keep the default theme when browser storage is unavailable.
    }
  }, [])

  useEffect(() => {
    if (theme !== 'system') return
    const query = window.matchMedia?.(DARK_QUERY)
    if (!query) return
    const update = () => setSystemDark(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [theme])

  useEffect(() => {
    applyTheme(palette, mode)
  }, [palette, mode])

  function setTheme(nextTheme: ConsoleTheme) {
    if (nextTheme === 'system') setSystemDark(window.matchMedia?.(DARK_QUERY).matches ?? false)
    setThemeState(nextTheme)
    try {
      window.localStorage.setItem(STORAGE_KEY, nextTheme)
      window.localStorage.removeItem(MODE_STORAGE_KEY)
    } catch {
      // The choice still applies while the page is open.
    }
  }

  return (
    <ConsoleThemeContext.Provider value={{ theme, palette, mode, setTheme }}>
      {children}
    </ConsoleThemeContext.Provider>
  )
}

export function useConsoleTheme(): ConsoleThemeContextValue {
  const context = useContext(ConsoleThemeContext)
  return context ?? {
    theme: 'field-guide' as const,
    palette: 'field-guide' as const,
    mode: 'light' as const,
    setTheme: () => {},
  }
}
