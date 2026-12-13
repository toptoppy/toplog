import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import ConsoleThemePicker from './ConsoleThemePicker'
import { ConsoleThemeProvider } from './ConsoleThemeProvider'

describe('ConsoleThemePicker', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.removeAttribute('data-console-theme')
    document.documentElement.style.cssText = ''
  })

  it('applies and persists a selected palette', async () => {
    render(
      <ConsoleThemeProvider>
        <ConsoleThemePicker />
      </ConsoleThemeProvider>
    )

    const themeButton = screen.getByRole('button', { name: 'Studio theme: Field Guide' })
    expect(themeButton.querySelector('svg')).toHaveAttribute('stroke-width', '1.5')
    fireEvent.click(themeButton)
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Teal Tangerine' }))

    expect(document.documentElement.dataset.consoleTheme).toBe('teal-tangerine')
    expect(document.documentElement.style.getPropertyValue('--console-paper')).toBe('#f2f8f5')
    expect(window.localStorage.getItem('toplog-console-theme')).toBe('teal-tangerine')
  })

  it('restores a previously selected palette', async () => {
    window.localStorage.setItem('toplog-console-theme', 'plum-sky')

    render(
      <ConsoleThemeProvider>
        <ConsoleThemePicker />
      </ConsoleThemeProvider>
    )

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Studio theme: Plum Sky' })).toBeInTheDocument()
    })
    expect(document.documentElement.dataset.consoleTheme).toBe('plum-sky')
    expect(document.documentElement.style.getPropertyValue('--console-accent')).toBe('#703c58')
  })

  it('switches to dark mode and persists the mode', async () => {
    render(
      <ConsoleThemeProvider>
        <ConsoleThemePicker />
      </ConsoleThemeProvider>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Studio theme: Field Guide' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Night Trail' }))

    expect(document.documentElement.dataset.consoleMode).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(document.documentElement.style.getPropertyValue('--console-paper')).toBe('#121413')
    expect(window.localStorage.getItem('toplog-console-theme')).toBe('night-trail')
  })

  it('restores an earlier dark mode choice as Night Trail', async () => {
    window.localStorage.setItem('toplog-console-theme', 'plum-sky')
    window.localStorage.setItem('toplog-console-mode', 'dark')

    render(<ConsoleThemeProvider><ConsoleThemePicker /></ConsoleThemeProvider>)

    await screen.findByRole('button', { name: 'Studio theme: Night Trail' })
    expect(document.documentElement.dataset.consoleMode).toBe('dark')
  })
})
