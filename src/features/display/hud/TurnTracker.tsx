import { useEffect, useState } from 'react'

import { turnOrder, type BattleState, type TurnSlot } from '@/domain'

import { TURN_TRACK_TOP, TURN_TRACK_WIDTH, turnSlotSize } from './hudLayout'
import { TurnTrack } from './TurnTrack'

/** How long a finished round stays up, so that its last turn is seen too. */
export const FULL_ROUND_MS = 1200

/** The round to show: the one in progress, or for a moment the one just over. */
function useShownRound(battle: BattleState): readonly TurnSlot[] {
  const round = battle.initiative?.round ?? 0
  const lastRound = battle.initiative?.lastRound ?? null
  const [seen, setSeen] = useState(round)
  const justOver = lastRound !== null && round === seen + 1
  if (round !== seen && !justOver) setSeen(round)

  useEffect(() => {
    if (!justOver) return
    const timer = setTimeout(() => setSeen(round), FULL_ROUND_MS)
    return () => clearTimeout(timer)
  }, [justOver, round])

  return justOver ? lastRound : turnOrder(battle)
}

/** The turns of the round, at the top centre between the two columns of the HUD. */
export function TurnTracker({ battle }: { battle: BattleState }) {
  const slots = useShownRound(battle)
  if (slots.length === 0) return null
  return (
    <div
      className="pointer-events-none absolute inset-x-0 flex justify-center"
      style={{ top: TURN_TRACK_TOP, zIndex: 1400 }}
    >
      <div className="jrpg-window h-auto! px-3! pt-6! pb-3! [--ornament-zoom:var(--ornament-tight)]">
        <div style={{ maxWidth: TURN_TRACK_WIDTH }}>
          <TurnTrack
            slots={slots}
            combatants={battle.combatants}
            size={turnSlotSize(slots.length)}
          />
        </div>
      </div>
    </div>
  )
}
