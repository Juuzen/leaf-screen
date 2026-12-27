import { showStudy } from '@/app/show/study'
import { showStore, useBattleStore, useShowStore } from '@/app/store'
import type { CombatantId } from '@/domain'

/** Opening and closing the study window of one enemy, and why it cannot be opened now. */
export function useStudy(id: CombatantId) {
  const fighting = useBattleStore((s) => s.battle.phase === 'active')
  const onScreen = useShowStore((s) => s.show.mode === 'battle')
  const open = useShowStore((s) => s.show.study?.combatantId === id)
  return {
    open,
    blocked: !fighting ? ('notFighting' as const) : !onScreen ? ('offScreen' as const) : null,
    toggle: () => {
      if (open) showStore.getState().dispatch({ type: 'SET_STUDY', study: null })
      else void showStudy(id)
    },
  }
}
