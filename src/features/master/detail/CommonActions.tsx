import { useTranslation } from 'react-i18next'

import { useBattleStore } from '@/app/store'
import type { Combatant } from '@/domain'
import { Button } from '@/shared/ui/Button'

import { useActionDraft } from '../action/actionDraft'
import { COMMON_ACTIONS, hinderAbility } from '../action/commonActions'
import { useTurnBlock } from '../initiative/useTurnBlock'

/** What everybody can do while the battle is on, and giving up the turn. */
export function CommonActions({ actor }: { actor: Combatant }) {
  const { t } = useTranslation()
  const dispatch = useBattleStore((s) => s.dispatch)
  const active = useBattleStore((s) => s.battle.phase === 'active')
  const tracked = useBattleStore((s) => s.battle.initiative !== null)
  const { blocked, reason } = useTurnBlock(actor)
  const advanceTurn = useActionDraft((s) => s.advanceTurn)
  const openAbility = useActionDraft((s) => s.openAbility)
  const done = useActionDraft((s) => s.done)
  if (!active) return null

  const perform = (name: string) => {
    const action = {
      actorId: actor.id,
      name,
      effect: null,
      soundAssetId: null,
      mpCost: 0,
      targets: [],
    }
    if (dispatch({ type: 'PERFORM_ACTION', action, takesTurn: advanceTurn }).ok) done()
  }

  return (
    <section aria-labelledby="common-actions" className="flex flex-col gap-2 pt-2">
      <h3 id="common-actions" className="text-xs font-medium tracking-wide text-muted uppercase">
        {t('master.common.title')}
      </h3>
      <div className="flex flex-wrap gap-2">
        {COMMON_ACTIONS.map((action) => {
          const name = t(`master.common.${action}`)
          return (
            <Button key={action} onClick={() => perform(name)}>
              {name}
            </Button>
          )
        })}
        <Button
          title={t('master.common.hinderHint')}
          onClick={() => openAbility(hinderAbility(t('master.common.hinder')))}
        >
          {t('master.common.hinder')}
        </Button>
        {tracked && (
          <Button
            variant="ghost"
            disabled={blocked}
            title={reason ?? t('master.turns.skipHint')}
            onClick={() => dispatch({ type: 'TAKE_TURN', id: actor.id })}
          >
            {t('master.turns.skip')}
          </Button>
        )}
      </div>
    </section>
  )
}
