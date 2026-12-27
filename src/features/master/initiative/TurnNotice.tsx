import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useBattleStore } from '@/app/store'
import type { Combatant } from '@/domain'
import { Toggle } from '@/shared/ui/fields'

import { useActionDraft } from '../action/actionDraft'
import { useTurnBlock } from './useTurnBlock'

/** What the next action of the selected combatant does to the initiative; nothing without one. */
export function TurnNotice({ actor }: { actor: Combatant }) {
  const { t } = useTranslation()
  const tracked = useBattleStore((s) => s.battle.initiative !== null)
  const { blocked, reason } = useTurnBlock(actor)
  const advanceTurn = useActionDraft((s) => s.advanceTurn)
  const setAdvanceTurn = useActionDraft((s) => s.setAdvanceTurn)
  if (!tracked) return null

  if (blocked) {
    return (
      <p
        role="note"
        className="flex items-start gap-2 border-b border-warning-line/60 bg-warning-soft/40 px-4 py-2.5 text-sm text-warning-text"
      >
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          <strong className="font-semibold">{reason}</strong> {t('master.turns.stays')}
        </span>
      </p>
    )
  }
  return (
    <div className="border-b border-line px-4 py-2.5">
      <Toggle label={t('master.turns.advance')} checked={advanceTurn} onChange={setAdvanceTurn} />
    </div>
  )
}
