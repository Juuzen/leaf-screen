import { LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { clearStage } from '@/app/show/session'
import { useBattleStore } from '@/app/store'
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog'

import { useLeave } from './leaveApp'

/** Asks before the app closes over a battle in progress (see leaveApp). */
export function LeaveBattleDialog() {
  const { t } = useTranslation()
  const { leave, cancel } = useLeave()
  const battle = useBattleStore((s) => s.battle.name)
  if (!leave) return null

  return (
    <ConfirmDialog
      title={t('master.leave.title')}
      text={t('master.leave.text', { battle: battle || t('master.screen.untitled') })}
      confirm={
        <>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          {t('master.leave.confirm')}
        </>
      }
      cancel={t('stage.interrupt.keep')}
      onConfirm={() => void clearStage().then(leave)}
      onClose={cancel}
    />
  )
}
