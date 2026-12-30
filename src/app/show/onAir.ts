import { battleStore, showStore, useBattleStore, useShowStore } from '@/app/store'
import type { BattleState, ShowState } from '@/domain'

const idOf = (show: ShowState, battle: BattleState) =>
  show.mode === 'battle' ? battle.encounterId : (show.live?.sceneId ?? null)

/** The scene or the encounter the players see now, by its id in the library; null = neither. */
export const onAirId = (shows = showStore, battles = battleStore): string | null =>
  idOf(shows.getState().show, battles.getState().battle)

export function useOnAirId(): string | null {
  const inBattle = useShowStore((s) => s.show.mode === 'battle')
  const sceneId = useShowStore((s) => s.show.live?.sceneId ?? null)
  const encounterId = useBattleStore((s) => s.battle.encounterId)
  return inBattle ? encounterId : sceneId
}
