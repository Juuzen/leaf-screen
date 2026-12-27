import { useTranslation } from 'react-i18next'

import { useBattleStore } from '@/app/store'
import { turnBlock, type Combatant } from '@/domain'

/** Why somebody cannot take the current turn, in words; null when they can. */
export function useTurnBlock({ id, name, side }: Combatant): string | null {
  const { t } = useTranslation()
  const block = useBattleStore((s) => (s.battle.initiative ? turnBlock(s.battle, id) : null))
  if (block === null) return null
  return block === 'otherSide'
    ? `${t(`display.turns.now.${side === 'ally' ? 'enemy' : 'ally'}`)}.`
    : t(`master.turns.blocked.${block}`, { name })
}
