import { useBattleStore, useShowStore } from '@/app/store'

import type { AudioPlan } from '@/domain'

/**
 * The sound chosen in the editor of what is on air: the scene, the encounter, or the map over the
 * scene. A map with nothing that starts by itself adds its music to that of the scene.
 */
export function useChosenAudio(): AudioPlan | null {
  const { mode, live, map } = useShowStore((s) => s.show)
  const encounter = useBattleStore((s) => s.battle.audio)
  if (mode === 'battle') return encounter
  const scene = live?.audio ?? null
  if (!map) return scene
  if (map.under || !scene) return map.audio
  return { ...scene, music: [...scene.music, ...map.audio.music] }
}

/** The effects chosen in the editor of what is on air. */
export function useChosenEffects() {
  const { mode, live } = useShowStore((s) => s.show)
  const encounter = useBattleStore((s) => s.battle.effects)
  return mode === 'battle' ? encounter : (live?.effects ?? [])
}
