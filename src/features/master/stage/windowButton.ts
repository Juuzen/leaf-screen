/** A key cap inside the JRPG window. */
export const KBD =
  'rounded bg-black/30 px-1.5 py-0.5 font-sans text-xs font-semibold [text-shadow:none] shadow-[inset_0_-1px_0_rgba(255,255,255,0.2)]'

/** A command inside the JRPG window (the on-air monitor). */
export const WINDOW_BUTTON =
  'control inline-flex h-9 items-center justify-center gap-1.5 px-3 text-sm font-semibold [text-shadow:none] focus-visible:outline-window-strong'

/** A window command that is on, or off. */
export const WINDOW_ON = 'bg-window-frame text-window-mid'
export const WINDOW_OFF = 'bg-black/25 text-window-ink hover:bg-black/40'

/** One of the quick commands under the monitor: icon and word, all as wide. */
export const QUICK_COMMAND = `${WINDOW_BUTTON} w-full px-2! disabled:cursor-not-allowed disabled:opacity-40`
