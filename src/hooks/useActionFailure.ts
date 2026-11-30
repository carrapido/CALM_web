import { useState } from 'react'
import { failureMessage } from '../services/api-client'

// Why the admin's last write failed, kept until she tries again or changes something.
// A write that works leaves no failure; the screen moves on as it did before.
export function useActionFailure() {
  const [failure, setFailure] = useState<string>()

  const attempt = (write: () => Promise<unknown>) => {
    setFailure(undefined)
    write().catch((error: unknown) => setFailure(failureMessage(error)))
  }

  const clearFailure = () => setFailure(undefined)

  return { failure, attempt, clearFailure }
}
