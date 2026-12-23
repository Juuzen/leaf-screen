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
      className={`h-8 max-w-full truncate rounded-md px-2.5 text-sm ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 ${
        on
          ? 'bg-indigo-500/20 text-white ring-indigo-400'
          : 'bg-slate-950 text-slate-300 ring-slate-700 hover:bg-slate-800'
      }`}
    >
      {name}
    </button>
  )
}
