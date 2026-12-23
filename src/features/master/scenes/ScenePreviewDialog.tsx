import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/shared/ui/Button'

/** The scene's stage on its own, for windows too narrow to keep it beside the controls. */
export function ScenePreviewDialog({
  onClose,
  children,
}: {
  onClose: () => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-label={t('sceneEditor.preview')}
      onClose={onClose}
      className="m-auto w-[min(64rem,95vw,calc((100dvh-10rem)*16/9))] rounded-xl border border-slate-700 bg-slate-950 text-slate-100 backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-3 p-4">
        <header className="flex items-center justify-between gap-4">
          <h2 className="font-display text-xl font-bold tracking-wide">
            {t('sceneEditor.preview')}
          </h2>
          <Button
            variant="ghost"
            className="w-10 px-0!"
            aria-label={t('sceneEditor.closePreview')}
            title={t('sceneEditor.closePreview')}
            onClick={() => dialog.current?.close()}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </header>
        {children}
        <p className="text-sm text-slate-400">{t('sceneEditor.previewHint')}</p>
      </div>
    </dialog>
  )
}
