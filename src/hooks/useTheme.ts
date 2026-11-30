import { useSyncExternalStore } from 'react'
import { chooseTheme, currentTheme, subscribeToTheme } from '../utils/theme'

// Every toggle on screen (phone header and sidebar) reads the same theme.
export function useTheme() {
  const theme = useSyncExternalStore(subscribeToTheme, currentTheme)
  const toggleTheme = () => chooseTheme(theme === 'dark' ? 'light' : 'dark')

  return { isDark: theme === 'dark', toggleTheme }
}
