/** One effect as a switch: lit while it is over the picture. */
export function EffectChip({
  name,
  on,
  onToggle,
}: {
  name: string
  on: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={`control h-8 max-w-full truncate px-2.5 text-sm ring-1 focus-visible:outline-focus ${
        on
          ? 'bg-accent/20 text-ink-strong ring-focus'
          : 'bg-field text-soft ring-edge hover:bg-raised'
      }`}
    >
      {name}
    </button>
  )
}
