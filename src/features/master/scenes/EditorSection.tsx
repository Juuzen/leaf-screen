import { useId, type ReactNode } from 'react'

type Props = {
  title: string
  hint?: string
  /** What the section adds or opens, at the right of its title. */
  action?: ReactNode
  /** Puts the controls in a panel; lists of rows, which have their own, do without. */
  boxed?: boolean
  children?: ReactNode
}

/** A titled part of a scene's or an encounter's editor. */
export function EditorSection({ title, hint, action, boxed, children }: Props) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <header className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h3 id={id} className="font-heading text-lg font-semibold tracking-wide text-ink">
            {title}
          </h3>
          {action}
        </header>
        {hint && <p className="max-w-prose text-sm text-muted">{hint}</p>}
      </div>
      {boxed ? (
        <div className="flex flex-col gap-5 rounded-lg bg-panel/60 p-4 ring-1 ring-line">
          {children}
        </div>
      ) : (
        children
      )}
    </section>
  )
}

/** What an empty list of the editor says in place of its rows. */
export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-edge p-4 text-sm text-muted">{children}</p>
  )
}
