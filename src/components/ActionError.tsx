// Why a write failed, beside the action that tried it; nothing while it has not failed.
export function ActionError({ failure }: { failure: string | undefined }) {
  if (failure === undefined) return null

  return (
    <p role="alert" className="rounded-lg bg-error-container p-space-md text-on-error-container">
      {failure}
    </p>
  )
}
