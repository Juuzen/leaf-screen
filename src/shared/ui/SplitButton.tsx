import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from './Button'
import { Popover } from './Popover'

type Props = {
  /** The command: icon and words. */
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  /** Tooltip of the command, e.g. why it is disabled. */
  title?: string
  /** Accessible name of the arrow and of what it opens. */
  settingsLabel: string
  /** What the arrow opens: how the command works. */
  settings: ReactNode
}

/** A command and, joined to it, an arrow that opens its settings. */
export function SplitButton({
  children,
  onClick,
  disabled,
  title,
  settingsLabel,
  settings,
}: Props) {
  return (
    <div className="flex gap-px">
      <Button
        className="min-w-0 flex-1 rounded-r-none"
        disabled={disabled}
        title={title}
        onClick={onClick}
      >
        {children}
      </Button>
      <Popover
        label={settingsLabel}
        align="start"
        triggerClassName="control relief inline-flex h-10 w-9 items-center justify-center rounded-l-none bg-raised text-ink ring-1 ring-stroke hover:bg-hover focus-visible:outline-muted aria-expanded:bg-hover"
        trigger={<ChevronDown className="h-4 w-4" aria-hidden="true" />}
      >
        {settings}
      </Popover>
    </div>
  )
}
