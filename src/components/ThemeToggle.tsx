import { useTheme } from '../hooks/useTheme'
import { Button } from './Button'
import { Icon } from './Icon'

type ThemeToggleProps = {
  // A full button in the sidebar; a bare 44px glyph in the phone header and the sign-in corner.
  look: 'button' | 'glyph'
}

// Names the mode it switches to, so the label always says what a press will do.
export function ThemeToggle({ look }: ThemeToggleProps) {
  const { isDark, toggleTheme } = useTheme()
  const label = isDark ? 'Modo claro' : 'Modo oscuro'
  const icon = isDark ? 'light_mode' : 'dark_mode'

  if (look === 'button') {
    return (
      <Button icon={icon} aria-pressed={isDark} onClick={toggleTheme}>
        {label}
      </Button>
    )
  }

  return (
    <button
      type="button"
      aria-pressed={isDark}
      title={label}
      onClick={toggleTheme}
      className="flex size-11 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-fill"
    >
      <Icon name={icon} className="text-[22px]" />
      <span className="sr-only">{label}</span>
    </button>
  )
}
