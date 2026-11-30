import { failureMessage } from '../services/api-client'
import { Button } from './Button'

type LoadErrorProps = {
  error: unknown
  onRetry: () => void
  className?: string
}

// Shown instead of "Cargando…" when the data failed to load, so a screen never waits forever.
export function LoadError({ error, onRetry, className = '' }: LoadErrorProps) {
  return (
    <div className={`flex flex-col gap-space-md rounded-lg bg-error-container p-space-md ${className}`}>
      <p role="alert" className="text-on-error-container">
        {failureMessage(error)}
      </p>
      <Button icon="refresh" onClick={onRetry} className="sm:self-start">
        Reintentar
      </Button>
    </div>
  )
}
