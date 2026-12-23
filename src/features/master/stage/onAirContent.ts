import { useBattleStore, useShowStore } from '@/app/store'

/** The sound chosen in the editor of what is on air: the scene, or the encounter. */
export function useChosenAudio() {
  const { mode, live } = useShowStore((s) => s.show)
  const encounter = useBattleStore((s) => s.battle.audio)
  return mode === 'battle' ? encounter : (live?.audio ?? null)
}

/** The effects chosen in the editor of what is on air. */
export function useChosenEffects() {
  const { mode, live } = useShowStore((s) => s.show)
  const encounter = useBattleStore((s) => s.battle.effects)
  return mode === 'battle' ? encounter : (live?.effects ?? [])
}
