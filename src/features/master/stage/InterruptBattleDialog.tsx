import { Radio } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { goLive } from '@/app/show/liveScene'
import { useBattleStore } from '@/app/store'
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog'

import { useInterruptBattle } from './sendScene'

/** Asks before a scene goes on air over a battle in progress (see sendScene). */
export function InterruptBattleDialog() {
  const { t } = useTranslation()
  const { scene, close } = useInterruptBattle()
  const battle = useBattleStore((s) => s.battle.name)
  if (!scene) return null

  return (
    <ConfirmDialog
      key={scene.id}
      title={t('stage.interrupt.title')}
      text={t('stage.interrupt.text', {
        battle: battle || t('master.screen.untitled'),
        scene: scene.name,
      })}
      confirm={
        <>
          <Radio className="h-4 w-4" aria-hidden="true" />
          {t('stage.interrupt.confirm')}
        </>
      }
      cancel={t('stage.interrupt.keep')}
      onConfirm={() => void goLive(scene.id)}
      onClose={close}
    />
  )
}
