import type { ReactNode } from 'react'

type ChoicesProps<T extends string> = {
  /** Names the group, and ties its radios together. */
  name: string
  legend: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  className: string
  children: (option: T) => ReactNode
}

/** A row of cards, one of them chosen: radios, so the arrow keys move the choice. */
export function Choices<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  className,
  children,
}: ChoicesProps<T>) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">
        {legend}
      </legend>
      <div className={className}>
        {options.map((option) => (
          <label
            key={option}
            className="flex cursor-pointer flex-col gap-2 rounded-lg p-2 text-sm text-ink-soft ring-1 ring-edge transition-colors hover:bg-raised/60 has-checked:bg-command/20 has-checked:text-ink-strong has-checked:ring-2 has-checked:ring-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={option === value}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            {children(option)}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
