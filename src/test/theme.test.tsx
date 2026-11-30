import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { emptyPanelProps } from './app-test-kit'
import { FakeAdminAccess, renderPanel, signInHeading } from './access-test-kit'

beforeEach(() => {
  window.location.hash = ''
  localStorage.clear()
  delete document.documentElement.dataset.theme
  vi.restoreAllMocks()
})

describe('Dark mode toggle', () => {
  it('sits in the phone header and in the sidebar, next to "Cerrar sesión"', () => {
    renderShell()

    expect(darkModeToggles()).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: 'Cerrar sesión' })).toHaveLength(2)
  })

  it('starts light, unpressed, on a light system', () => {
    renderShell()

    darkModeToggles().forEach((toggle) => expect(toggle).toHaveAttribute('aria-pressed', 'false'))
    expect(screen.queryByRole('button', { name: 'Modo claro' })).not.toBeInTheDocument()
  })

  it('turns the whole page dark and relabels every toggle', async () => {
    renderShell()

    await userEvent.click(darkModeToggles()[0])

    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    const lightModeToggles = screen.getAllByRole('button', { name: 'Modo claro' })
    expect(lightModeToggles).toHaveLength(2)
    lightModeToggles.forEach((toggle) => expect(toggle).toHaveAttribute('aria-pressed', 'true'))
    expect(screen.queryByRole('button', { name: 'Modo oscuro' })).not.toBeInTheDocument()
  })

  it('turns back to light on a second press', async () => {
    renderShell()

    await userEvent.click(darkModeToggles()[0])
    await userEvent.click(screen.getAllByRole('button', { name: 'Modo claro' })[1])

    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    expect(darkModeToggles()).toHaveLength(2)
    expect(localStorage.getItem('calm-theme')).toBe('light')
  })

  it('remembers the choice on the next visit', async () => {
    const { unmount } = renderShell()
    await userEvent.click(darkModeToggles()[0])
    unmount()
    delete document.documentElement.dataset.theme

    renderShell()

    expect(localStorage.getItem('calm-theme')).toBe('dark')
    screen
      .getAllByRole('button', { name: 'Modo claro' })
      .forEach((toggle) => expect(toggle).toHaveAttribute('aria-pressed', 'true'))
  })

  it('follows a dark system on the first visit', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => systemPrefers(query, 'dark'))

    renderShell()

    expect(screen.getAllByRole('button', { name: 'Modo claro' })).toHaveLength(2)
  })

  it('keeps a saved light choice over a dark system', () => {
    localStorage.setItem('calm-theme', 'light')
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => systemPrefers(query, 'dark'))

    renderShell()

    expect(darkModeToggles()).toHaveLength(2)
  })

  it('is on the sign-in screen too', async () => {
    renderPanel(new FakeAdminAccess())
    await signInHeading()

    await userEvent.click(screen.getByRole('button', { name: 'Modo oscuro' }))

    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(screen.getByRole('button', { name: 'Modo claro' })).toHaveAttribute('aria-pressed', 'true')
  })
})

function renderShell() {
  return render(<App {...emptyPanelProps()} />)
}

function darkModeToggles(): HTMLElement[] {
  return screen.getAllByRole('button', { name: 'Modo oscuro' })
}

function systemPrefers(query: string, scheme: 'light' | 'dark'): MediaQueryList {
  return {
    matches: query === `(prefers-color-scheme: ${scheme})`,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }
}
