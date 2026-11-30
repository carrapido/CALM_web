export type Theme = 'light' | 'dark'

// index.html shows the same choice before the first paint, so keep the two in step.
const THEME_STORAGE_KEY = 'calm-theme'

const themeListeners = new Set<() => void>()

// The theme on screen: the one already shown, else her saved choice, else the system's.
export function currentTheme(): Theme {
  return shownTheme() ?? savedTheme() ?? systemTheme()
}

export function chooseTheme(theme: Theme) {
  localStorage.setItem(THEME_STORAGE_KEY, theme)
  document.documentElement.dataset.theme = theme
  themeListeners.forEach((listener) => listener())
}

export function subscribeToTheme(listener: () => void): () => void {
  themeListeners.add(listener)
  return () => {
    themeListeners.delete(listener)
  }
}

function shownTheme(): Theme | undefined {
  return asTheme(document.documentElement.dataset.theme)
}

function savedTheme(): Theme | undefined {
  return asTheme(localStorage.getItem(THEME_STORAGE_KEY))
}

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function asTheme(value: string | null | undefined): Theme | undefined {
  return value === 'light' || value === 'dark' ? value : undefined
}
