import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/shared/ui/Button'

type Props = {
  title: string
  text: string
  /** The command that stops the battle, with its icon. */
  confirm: ReactNode
  onConfirm: () => void
  onClose: () => void
}

/** Asks the GM before something puts an end to the battle in progress. */
export function StopBattleDialog({ title, text, confirm, onConfirm, onClose }: Props) {
  const { t } = useTranslation()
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
          {/* First, so the dialog opens with the focus on it: Enter twice keeps the battle. */}
          <Button onClick={() => dialog.current?.close()}>{t('stage.interrupt.keep')}</Button>
          <Button
            variant="danger"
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
