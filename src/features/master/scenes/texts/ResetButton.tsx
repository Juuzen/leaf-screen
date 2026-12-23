import { RotateCcw } from 'lucide-react'

import { Button } from '@/shared/ui/Button'

/** Back to the default. It stays in place when there is nothing to undo, so nothing jumps. */
export function ResetButton({
  label,
  onReset,
  className = 'w-10',
}: {
  label: string
  /** null when already at the default. */
  onReset: (() => void) | null
  className?: string
}) {
  return (
    <Button
      variant="ghost"
      className={`px-0! ${className}`}
      aria-label={label}
      title={label}
      disabled={onReset === null}
      onClick={() => onReset?.()}
    >
      <RotateCcw className="h-4 w-4" aria-hidden="true" />
    </Button>
  )
}
