import { Info } from 'lucide-react'
import { useId, useRef, useState } from 'react'

/** Width of the text, and how far it starts to the left of the icon, in px. */
const WIDTH = 256
const OFFSET = 32
const MARGIN = 8

/** An info icon beside a label: its explanation shows on hover, on focus and on a tap. */
export function InfoTip({ label, text }: { label: string; text: string }) {
  const id = useId()
  const icon = useRef<HTMLSpanElement>(null)
  /** Where the text starts from the icon, kept inside the window; null when closed. */
  const [left, setLeft] = useState<number | null>(null)
  const show = () => {
    const at = icon.current?.getBoundingClientRect().left ?? 0
    const room = document.documentElement.clientWidth - MARGIN - WIDTH - at
    setLeft(Math.max(Math.min(-OFFSET, room), MARGIN - at))
  }
  const hide = () => setLeft(null)
  return (
    <span ref={icon} className="relative inline-flex" onPointerEnter={show} onPointerLeave={hide}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        onFocus={show}
        onBlur={hide}
        onKeyDown={(e) => e.key === 'Escape' && hide()}
        className="rounded-full text-slate-400 hover:text-white focus-visible:outline-2 focus-visible:outline-indigo-400"
      >
        <Info className="h-4 w-4" aria-hidden="true" />
      </button>
      {/* The padding bridges the gap, so the pointer can reach the text. */}
      <span
        id={id}
        role="tooltip"
        hidden={left === null}
        style={{ left: left ?? 0, width: WIDTH }}
        className="absolute bottom-full z-50 pb-2"
      >
        <span className="block rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-slate-100 shadow-[0_10px_30px_rgba(0,0,0,0.55)]">
          {text}
        </span>
      </span>
    </span>
  )
}
