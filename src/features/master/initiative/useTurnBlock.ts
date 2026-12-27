import { useTranslation } from 'react-i18next'

import { useBattleStore } from '@/app/store'
import { turnBlock, type Combatant } from '@/domain'

/** Whether somebody cannot take the current turn, and why, in words. */
export function useTurnBlock({ id, name, side }: Combatant): {
  blocked: boolean
  reason: string | undefined
} {
  const { t } = useTranslation()
  const block = useBattleStore((s) => (s.battle.initiative ? turnBlock(s.battle, id) : null))
  if (block === null) return { blocked: false, reason: undefined }
  const reason =
    block === 'otherSide'
      ? `${t(`display.turns.now.${side === 'ally' ? 'enemy' : 'ally'}`)}.`
      : t(`master.turns.blocked.${block}`, { name })
  return { blocked: true, reason }
}
