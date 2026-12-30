import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createLibrary } from '@/app/library/library'
import { createBattleStore, createShowStore, type BattleStore, type ShowStore } from '@/app/store'
import {
  upgradeAudioPlan,
  createEncounter,
  createNarrativeScene,
  DEFAULT_SHOW_DEFAULTS,
  resolveLiveScene,
  NO_OWN_OUTCOMES,
  type NarrativeScene,
  type NewScene,
} from '@/domain'
import { startEncounterCommand } from '@/domain/encounter.test-utils'

import { LibraryDb } from '@/infra/library/libraryDb'

import { linkBattleToShow, useBattleShowLink } from './battleLink'
import { startBattleTimer } from './battleTimer'

let battle: BattleStore
let show: ShowStore

const molo = resolveLiveScene(
  {
    ...(createNarrativeScene('molo', 'Il molo') as NarrativeScene),
    areaId: 'a',
    order: 0,
    updatedAt: 0,
  },
  DEFAULT_SHOW_DEFAULTS,
)

const goblin = { id: 'goblin', name: 'Goblin', side: 'enemy', maxHp: 20 } as const
const start = (changes: Parameters<typeof startEncounterCommand>[0] = {}) =>
  battle.getState().dispatch(startEncounterCommand({ combatants: [goblin], ...changes }))
const end = (now = 0) =>
  battle.getState().dispatch({ type: 'END_BATTLE', outcome: { kind: 'victory', text: '' }, now })

beforeEach(() => {
  battle = createBattleStore({ storage: null })
  show = createShowStore({ storage: null })
  show.getState().dispatch({ type: 'GO_LIVE', scene: molo })
})

describe('the screen follows the battle', () => {
  it('gives the screen to an encounter as soon as it starts', () => {
    const stop = linkBattleToShow({ battleStore: battle, showStore: show })
    start()
    expect(show.getState().show).toMatchObject({ mode: 'battle', cue: 2 })
    stop()
  })

  it('gives the screen back to the scene when the field is cleared', () => {
    const stop = linkBattleToShow({ battleStore: battle, showStore: show })
    start()
    end()
    // The outcome banner is part of the battle: the screen stays on it.
    expect(show.getState().show.mode).toBe('battle')

    battle.getState().dispatch({ type: 'END_ENCOUNTER' })
    expect(show.getState().show).toMatchObject({ mode: 'scene', live: { sceneId: 'molo' } })
    stop()
  })

  it('stays on the battle when an ended battle resumes', () => {
    const stop = linkBattleToShow({ battleStore: battle, showStore: show })
    start()
    end()
    battle.getState().dispatch({ type: 'RESUME_BATTLE' })
    expect(show.getState().show).toMatchObject({ mode: 'battle', cue: 2 })
    stop()
  })

  it('an encounter after an ended one makes its own entrance, also when it is the same', () => {
    const stop = linkBattleToShow({ battleStore: battle, showStore: show })
    start({ audio: upgradeAudioPlan('war', 3) })
    end()
    start({ encounterId: 'altro', audio: upgradeAudioPlan('duel', 3) })
    expect(show.getState().show).toMatchObject({
      mode: 'battle',
      cue: 3,
      audio: { music: { assetId: 'duel' } },
    })
    end()
    start({ encounterId: 'altro', audio: upgradeAudioPlan('duel', 3) })
    expect(show.getState().show.cue).toBe(4)
    battle.getState().dispatch({ type: 'END_ENCOUNTER' })
    expect(show.getState().show).toMatchObject({ mode: 'scene', live: { sceneId: 'molo' } })
    stop()
  })

  it('stops following when asked, and while the Master is closed', () => {
    const { unmount } = renderHook(() =>
      useBattleShowLink({ battleStore: battle, showStore: show }),
    )
    unmount()
    start()
    expect(show.getState().show.mode).toBe('scene')
  })

  it('the battle brings its music, the ending its own, and the scene starts its again', async () => {
    const library = createLibrary(new LibraryDb('test-battle-link'))
    const blob = new Blob(['x'], { type: 'audio/ogg' })
    const fanfare = await library.addAsset({ name: 'Fanfara', blob, role: 'music' })
    const sounds = await library.getSoundSettings()
    sounds.outcomes.victory = { assetId: fanfare.id, loop: false }
    await library.saveSoundSettings(sounds)

    const stop = linkBattleToShow({ battleStore: battle, showStore: show, library })
    const heard = () => show.getState().show.audio.music?.assetId ?? null
    expect(heard()).toBeNull()
    start({ audio: upgradeAudioPlan('war', 3) })
    expect(heard()).toBe('war')
    end()
    await vi.waitFor(() => expect(heard()).toBe(fanfare.id))
    expect(show.getState().show.audio.music?.loop).toBe(false)
    battle.getState().dispatch({ type: 'RESUME_BATTLE' })
    expect(heard()).toBe('war')
    battle.getState().dispatch({ type: 'END_ENCOUNTER' })
    expect(heard()).toBeNull()
    stop()
    await library.db.delete()
  })

  it("an encounter's own ending music comes before the general one", async () => {
    const library = createLibrary(new LibraryDb('test-battle-link-own'))
    const music = (name: string) =>
      library.addAsset({ name, blob: new Blob([name], { type: 'audio/ogg' }), role: 'music' })
    const [fanfare, hymn] = [await music('Fanfara'), await music('Inno')]
    const sounds = await library.getSoundSettings()
    sounds.outcomes.victory = { assetId: fanfare.id, loop: false }
    await library.saveSoundSettings(sounds)
    const victory = { ...NO_OWN_OUTCOMES.victory, music: { assetId: hymn.id, loop: true } }
    await library.addScene(
      {
        ...createEncounter('agguato', 'Agguato'),
        outcomes: { ...NO_OWN_OUTCOMES, victory },
      } as NewScene,
      null,
    )

    const stop = linkBattleToShow({ battleStore: battle, showStore: show, library })
    const heard = () => show.getState().show.audio.music
    start()
    end()
    await vi.waitFor(() => expect(heard()).toMatchObject({ assetId: hymn.id, loop: true }))

    // The encounter was deleted while it was on air.
    battle.getState().dispatch({ type: 'RESUME_BATTLE' })
    await library.deleteScene('agguato')
    end()
    await vi.waitFor(() => expect(heard()).toMatchObject({ assetId: fanfare.id, loop: false }))
    stop()
    await library.db.delete()
  })

  it('with an intro, the fighters come in when it ends, after a reload too', () => {
    vi.useFakeTimers()
    const links = [linkBattleToShow({ battleStore: battle, showStore: show })]
    links.push(startBattleTimer({ battleStore: battle, showStore: show }))
    start({
      audio: upgradeAudioPlan('war', 3),
      intro: { assetId: 'horn', volume: 100, fadeSeconds: 2, durationSeconds: 8 },
    })
    expect(show.getState().show).toMatchObject({
      mode: 'battle',
      audio: { intro: { assetId: 'horn' }, music: { assetId: 'war' } },
    })
    const { run } = show.getState().show.audio.music!
    vi.advanceTimersByTime(5000)
    links.pop()!()
    links.push(startBattleTimer({ battleStore: battle, showStore: show }))
    vi.advanceTimersByTime(2999)
    expect(battle.getState().battle.phase).toBe('intro')
    vi.advanceTimersByTime(1)
    expect(battle.getState().battle.phase).toBe('active')
    // The music goes on by itself: nothing starts again.
    expect(show.getState().show.audio).toMatchObject({ intro: null, music: { run } })
    for (const stop of links) stop()
    vi.useRealTimers()
  })

  describe('once it has ended', () => {
    let links: (() => void)[]
    const phase = () => battle.getState().battle.phase
    const follow = () => links.push(startBattleTimer({ battleStore: battle, showStore: show }))

    beforeEach(() => {
      vi.useFakeTimers()
      links = [linkBattleToShow({ battleStore: battle, showStore: show })]
      follow()
    })
    afterEach(() => {
      for (const stop of links) stop()
      vi.useRealTimers()
    })

    it('leaves the screen when the banner has been up long enough, after a reload too', () => {
      start()
      end(Date.now())
      vi.advanceTimersByTime(6000)
      links.pop()!()
      follow()
      vi.advanceTimersByTime(3999)
      expect(phase()).toBe('ended')
      vi.advanceTimersByTime(1)
      expect(phase()).toBe('idle')
      expect(show.getState().show).toMatchObject({ mode: 'scene', live: { sceneId: 'molo' } })
    })

    it('closes at once if its time went by while the Master was closed', () => {
      start()
      links.pop()!()
      end(Date.now())
      vi.advanceTimersByTime(60_000)
      follow()
      vi.advanceTimersByTime(0)
      expect(phase()).toBe('idle')
    })

    it('does not close a battle that was resumed, nor the encounter that came next', () => {
      start()
      end(Date.now())
      battle.getState().dispatch({ type: 'RESUME_BATTLE' })
      vi.advanceTimersByTime(60_000)
      expect(phase()).toBe('active')

      end(Date.now())
      vi.advanceTimersByTime(5000)
      start({ encounterId: 'altro' })
      vi.advanceTimersByTime(60_000)
      expect(battle.getState().battle).toMatchObject({ phase: 'active', encounterId: 'altro' })
    })
  })
})
