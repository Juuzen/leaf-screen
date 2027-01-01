import { useEffect } from 'react'

import { library as defaultLibrary, type Library } from '@/app/library/library'
import {
  battleStore as defaultBattleStore,
  showStore as defaultShowStore,
  type BattleStore,
  type ShowStore,
} from '@/app/store'
import {
  defaultTrack,
  isEncounter,
  outcomeMusic,
  resolveTrack,
  type BattleState,
  type ShowCommand,
} from '@/domain'

/** The battle takes the screen, with all the encounter brings. */
export const enterBattle = (battle: BattleState): ShowCommand => ({
  type: 'ENTER_BATTLE',
  fadeSeconds: battle.fadeSeconds ?? undefined,
  audio: battle.audio,
  // Back from the scene in the middle of a fight, the intro does not play again.
  intro: battle.phase === 'intro' ? battle.intro : null,
  effects: battle.effects,
  transition: battle.transition,
})

/** An ended battle that goes on keeps its fighters; one that starts again has new ones. */
const isResumed = (now: BattleState, before: BattleState) =>
  now.phase === 'active' && now.combatants === before.combatants

type Deps = { battleStore?: BattleStore; showStore?: ShowStore; library?: Library }

/** The music of the ending takes over from the battle's; without one, silence. */
async function playOutcome(battle: BattleState, store: ShowStore, library: Library) {
  const { cue, mode } = store.getState().show
  if (mode !== 'battle') return
  const encounter = battle.encounterId ? await library.getScene(battle.encounterId) : undefined
  const own = encounter && isEncounter(encounter) ? encounter.outcomes : undefined
  const music = outcomeMusic(battle.outcome?.kind, own, await library.getSoundSettings())
  const asset = music?.assetId ? await library.getAsset(music.assetId) : undefined
  const { musicFadeSeconds } = await library.getShowDefaults()
  // The GM moved on while the library was being read.
  if (store.getState().show.cue !== cue) return
  const track =
    music && asset ? { ...resolveTrack(asset.id, asset, musicFadeSeconds), loop: music.loop } : null
  store.getState().dispatch({ type: 'PLAY_MUSIC', track })
}

/**
 * The player screen follows the battle. An encounter that starts takes the screen, also from an
 * ended one; when it is over the screen goes back to the scene that was on before, with its
 * crossfade, or to black. Returns the function that stops following.
 */
export function linkBattleToShow({
  battleStore = defaultBattleStore,
  showStore = defaultShowStore,
  library = defaultLibrary,
}: Deps = {}): () => void {
  return battleStore.subscribe((state, previous) => {
    const now = state.battle.phase
    const before = previous.battle.phase
    if (now === before) return
    const { dispatch } = showStore.getState()
    if (now === 'idle') dispatch({ type: 'EXIT_BATTLE' })
    else if (
      before === 'idle' ||
      (before === 'ended' && !isResumed(state.battle, previous.battle))
    ) {
      dispatch(enterBattle(state.battle))
    } else if (before === 'intro') {
      dispatch({ type: 'END_INTRO' })
    } else if (now === 'ended') {
      // The banner of the outcome needs the screen.
      dispatch({ type: 'SET_STUDY', study: null })
      dispatch({ type: 'HIDE_CLOCKS' })
      void playOutcome(state.battle, showStore, library)
    } else {
      // Resumed: the battle's own music again.
      dispatch({ type: 'PLAY_MUSIC', track: defaultTrack(state.battle.audio) })
    }
  })
}

/** Keeps the screen following the battle while the Master is open. */
export function useBattleShowLink(deps: Deps = {}) {
  const { battleStore, showStore, library } = deps
  useEffect(
    () => linkBattleToShow({ battleStore, showStore, library }),
    [battleStore, showStore, library],
  )
}
