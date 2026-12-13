'use client'

import { Check, Laptop, Palette } from 'lucide-react'
import { DropdownMenu, type DropdownMenuOption } from '@astryxdesign/core/DropdownMenu'
import { IconButton } from '@astryxdesign/core/IconButton'
import { CONSOLE_THEMES, useConsoleTheme, type ConsoleTheme, type ConsoleThemeId } from './ConsoleThemeProvider'

const palettes = Object.keys(CONSOLE_THEMES) as ConsoleThemeId[]
const standardPalettes = palettes.filter(id => !('special' in CONSOLE_THEMES[id]))

export default function ConsoleThemePicker() {
  const { theme, palette, setTheme } = useConsoleTheme()
  const current = CONSOLE_THEMES[palette].label
  const item = (id: ConsoleTheme) => ({
    id,
    label: <>{id === 'system' ? 'System' : CONSOLE_THEMES[id].label}{theme === id && <span className="sr-only"> (selected)</span>}</>,
    endContent: theme === id ? <Check size={16} strokeWidth={1.5} aria-hidden="true" /> : undefined,
    hasCloseOnSelect: true,
    onClick: () => setTheme(id),
  })
  const items: DropdownMenuOption[] = [
    { ...item('system'), icon: <Laptop size={16} strokeWidth={1.5} aria-hidden="true" />, description: theme === 'system' ? `Using ${current}` : undefined },
    { type: 'section', id: 'light', title: 'Light', items: standardPalettes.filter(id => !('dark' in CONSOLE_THEMES[id])).map(item) },
    { type: 'section', id: 'dark', title: 'Dark', items: standardPalettes.filter(id => 'dark' in CONSOLE_THEMES[id]).map(item) },
    { type: 'section', id: 'special', title: 'Special editions', items: palettes.filter(id => 'special' in CONSOLE_THEMES[id]).map(item) },
  ]

  return (
    <DropdownMenu
      items={items}
      placement="below"
      alignment="end"
      renderTrigger={(props) => (
        <IconButton {...props} label={`Studio theme: ${current}`} variant="ghost" icon={<Palette size={16} strokeWidth={1.5} aria-hidden="true" />} />
      )}
    />
  )
}
