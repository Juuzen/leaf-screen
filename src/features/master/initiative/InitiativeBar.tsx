import { Undo2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useBattleActions, useBattleStore } from '@/app/store'
import { canFreeTurn, turnOrder, type Initiative, type Side } from '@/domain'
import { TurnTrack } from '@/features/display'
import { Button } from '@/shared/ui/Button'
import { Menu } from '@/shared/ui/Menu'

/** Side of a place of the round here, in px: smaller than on the player screen. */
const SLOT = 36

/** Before the round: which side the players' roll gave the initiative to. */
function WhoGoesFirst({ onChoose }: { onChoose: (first: Side) => void }) {
  const { t } = useTranslation()
  return (
    <>
      <p className="text-sm font-medium text-ink-soft">{t('master.turns.who')}</p>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => onChoose('ally')}>
          {t('display.party')}
        </Button>
        <Button size="sm" onClick={() => onChoose('enemy')}>
          {t('display.enemies')}
        </Button>
      </div>
    </>
  )
}

function Round({ initiative }: { initiative: Initiative }) {
  const { t } = useTranslation()
  const { dispatch } = useBattleActions()
  const battle = useBattleStore((s) => s.battle)
  const restart = (first: Side | null) => dispatch({ type: 'SET_INITIATIVE', first })
  return (
    <>
      <p className="font-heading text-lg font-semibold tracking-wide text-ink tabular-nums">
        {t('master.turns.round', { n: initiative.round })}
      </p>
      {/* The same places the players see, on dark like their screen: white marks who is next. */}
      <div className="flex min-w-0 flex-1 justify-center">
        <div className="rounded-lg bg-panel px-3 pt-4 pb-2 scheme-dark">
          <TurnTrack slots={turnOrder(battle)} combatants={battle.combatants} size={SLOT} />
        </div>
      </div>
      <div className="flex items-center gap-1">
        <Button
          size="sm"
          disabled={!canFreeTurn(initiative)}
          title={t('master.turns.freeHint')}
          onClick={() => dispatch({ type: 'FREE_LAST_TURN' })}
        >
          <Undo2 className="h-4 w-4" aria-hidden="true" />
          {t('master.turns.free')}
        </Button>
        <Menu
          label={t('master.turns.more')}
          items={[
            { label: t('master.turns.restart.ally'), onSelect: () => restart('ally') },
            { label: t('master.turns.restart.enemy'), onSelect: () => restart('enemy') },
            { label: t('master.turns.remove'), danger: true, onSelect: () => restart(null) },
          ]}
        />
      </div>
    </>
  )
}

/** The initiative of the battle in progress: who won it, then the turns of the round. */
export function InitiativeBar() {
  const { t } = useTranslation()
  const { dispatch } = useBattleActions()
  const active = useBattleStore((s) => s.battle.phase === 'active')
  const initiative = useBattleStore((s) => s.battle.initiative)
  if (!active) return null
  return (
    <section
      aria-label={t('master.turns.title')}
      className="panel flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2"
    >
      {initiative ? (
        <Round initiative={initiative} />
      ) : (
        <WhoGoesFirst onChoose={(first) => dispatch({ type: 'SET_INITIATIVE', first })} />
      )}
    </section>
  )
}
