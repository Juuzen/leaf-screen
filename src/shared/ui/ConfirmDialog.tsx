import { useEffect, useId, useRef, type ReactNode } from 'react'

import { Button, type ButtonVariant } from './Button'

type Props = {
  title: string
  text: string
  /** The command, with its icon. */
  confirm: ReactNode
  confirmVariant?: ButtonVariant
  /** It cannot be done now: the text says why. */
  confirmDisabled?: boolean
  /** The way out. */
  cancel: string
  onConfirm: () => void
  onClose: () => void
}

/** Asks before a command that cannot be taken back. */
export function ConfirmDialog({
  title,
  text,
  confirm,
  confirmVariant = 'danger',
  confirmDisabled,
  cancel,
  onConfirm,
  onClose,
}: Props) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onClose={onClose}
      className="m-auto w-[min(28rem,95vw)] rounded-xl border border-edge bg-canvas text-ink backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-4 p-5">
        <h2 id={`${id}-title`} className="font-heading text-xl font-bold tracking-wide">
          {title}
        </h2>
        <p id={`${id}-text`} className="text-sm text-ink-soft">
          {text}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          {/* First, so the dialog opens with the focus on it: Enter twice changes nothing. */}
          <Button onClick={() => dialog.current?.close()}>{cancel}</Button>
          <Button
            variant={confirmVariant}
            disabled={confirmDisabled}
            onClick={() => {
              onConfirm()
              dialog.current?.close()
            }}
          >
            {confirm}
          </Button>
        </div>
      </div>
    </dialog>
  )
}
