import { Radio } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { goLive } from '@/app/show/liveScene'
import { useBattleStore } from '@/app/store'
import { Button } from '@/shared/ui/Button'

import { useInterruptBattle } from './sendScene'

function Ask({ scene }: { scene: { id: string; name: string } }) {
  const { t } = useTranslation()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const close = useInterruptBattle((s) => s.close)
  const battle = useBattleStore((s) => s.battle.name)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onClose={close}
      className="m-auto w-[min(28rem,95vw)] rounded-xl border border-edge bg-canvas text-ink backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-4 p-5">
        <h2 id={`${id}-title`} className="font-heading text-xl font-bold tracking-wide">
          {t('stage.interrupt.title')}
        </h2>
        <p id={`${id}-text`} className="text-sm text-ink-soft">
          {t('stage.interrupt.text', {
            battle: battle || t('master.screen.untitled'),
            scene: scene.name,
          })}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          {/* First, so the dialog opens with the focus on it: Enter twice keeps the battle. */}
          <Button onClick={() => dialog.current?.close()}>{t('stage.interrupt.keep')}</Button>
          <Button
            variant="danger"
            onClick={() => {
              void goLive(scene.id)
              dialog.current?.close()
            }}
          >
            <Radio className="h-4 w-4" aria-hidden="true" />
            {t('stage.interrupt.confirm')}
          </Button>
        </div>
      </div>
    </dialog>
  )
}

/** Asks before a scene goes on air over a battle in progress (see sendScene). */
export function InterruptBattleDialog() {
  const scene = useInterruptBattle((s) => s.scene)
  return scene && <Ask key={scene.id} scene={scene} />
}
