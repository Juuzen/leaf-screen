import { describe, expect, it, vi } from 'vitest'
import type { StateStorage } from 'zustand/middleware'

import { createCombatant, createEmptyBattle, type BattleState } from '@/domain'

import {
  BATTLE_STORAGE_KEY,
  BATTLE_STORAGE_VERSION,
  createBattleStore,
  type BattleChange,
} from './battleStore'

function memoryStorage(initial: Record<string, string> = {}): StateStorage & {
  data: Record<string, string>
} {
  const data = { ...initial }
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v
    },
    removeItem: (k) => {
      delete data[k]
    },
  }
}

const addHero = {
  type: 'ADD_COMBATANT',
  combatant: { id: 'hero', name: 'Hero', side: 'ally', maxHp: 40 },
} as const

describe('battle store', () => {
  it('applies commands and publishes the resulting change', () => {
    const store = createBattleStore({ storage: null })
    const changes: BattleChange[] = []
    store.changes.subscribe((c) => changes.push(c))

    store.getState().dispatch(addHero)
    store.getState().dispatch({ type: 'DAMAGE', id: 'hero', amount: 25 })

    expect(store.getState().battle.combatants[0]?.hp).toBe(15)
    expect(changes).toHaveLength(2)
    expect(changes[1]?.events.map((e) => e.type)).toEqual(['DAMAGED', 'CRISIS_ENTERED'])
  })

  it('records domain errors without changing state', () => {
    const store = createBattleStore({ storage: null })
    const listener = vi.fn<(c: BattleChange) => void>()
    store.changes.subscribe(listener)

    const result = store.getState().dispatch({ type: 'DAMAGE', id: 'ghost', amount: 1 })

    expect(result.ok).toBe(false)
    expect(store.getState().lastError?.code).toBe('COMBATANT_NOT_FOUND')
    expect(listener).not.toHaveBeenCalled()

    store.getState().clearError()
    expect(store.getState().lastError).toBeNull()
  })

  it('publishes nothing for no-op commands', () => {
    const store = createBattleStore({ storage: null })
    const listener = vi.fn<(c: BattleChange) => void>()
    store.getState().dispatch(addHero)
    store.changes.subscribe(listener)
    const status = { type: 'SET_STATUS', id: 'hero', status: 'slow', active: true } as const
    store.getState().dispatch(status)
    store.getState().dispatch(status)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('publishes an action that changes nothing: the players still see it', () => {
    const store = createBattleStore({ storage: null })
    store.getState().dispatch(addHero)
    const listener = vi.fn<(c: BattleChange) => void>()
    store.changes.subscribe(listener)
    const guard = { actorId: 'hero', name: 'Guardia', effect: null, soundAssetId: null }
    store.getState().dispatch({
      type: 'PERFORM_ACTION',
      action: { ...guard, mpCost: 0, targets: [] },
    })
    expect(listener.mock.calls[0]?.[0].events).toMatchObject([
      { type: 'ACTION_PERFORMED', name: 'Guardia' },
    ])
  })

  describe('persistence', () => {
    it('saves the battle and restores it in a new store', () => {
      const storage = memoryStorage()
      const first = createBattleStore({ storage })
      first.getState().dispatch(addHero)
      first.getState().dispatch({ type: 'DAMAGE', id: 'hero', amount: 5 })

      const saved = JSON.parse(storage.data[BATTLE_STORAGE_KEY] ?? '{}')
      expect(Object.keys(saved.state)).toEqual(['battle'])

      const second = createBattleStore({ storage })
      expect(second.getState().battle.combatants[0]?.hp).toBe(35)
    })

    it('ignores corrupt persisted data', () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      const corrupt: BattleState = {
        ...createEmptyBattle(),
        combatants: [
          { ...createCombatant({ id: 'x', name: 'X', side: 'ally', maxHp: 5 }), hp: 99 },
        ],
      }
      const storage = memoryStorage({
        [BATTLE_STORAGE_KEY]: JSON.stringify({
          state: { battle: corrupt },
          version: BATTLE_STORAGE_VERSION,
        }),
      })

      const store = createBattleStore({ storage })
      expect(store.getState().battle).toEqual(createEmptyBattle())
    })

    it('keeps a battle saved when every ending stayed up the same time', () => {
      const { outcomes: _none, ...old } = {
        ...createEmptyBattle('Agguato'),
        phase: 'active',
        combatants: [createCombatant({ id: 'x', name: 'Lyra', side: 'ally', maxHp: 40, hp: 7 })],
      }
      const storage = memoryStorage({
        [BATTLE_STORAGE_KEY]: JSON.stringify({
          state: { battle: { ...old, outcomeSeconds: 15 } },
          version: 15,
        }),
      })
      const { battle } = createBattleStore({ storage }).getState()
      expect(battle).toMatchObject({ phase: 'active', combatants: [{ name: 'Lyra', hp: 7 }] })
      const same = { text: '', seconds: 15 }
      const side = { ...same, auto: true, delaySeconds: 3 }
      expect(battle.outcomes).toEqual({ victory: side, defeat: side, flee: same, custom: same })
    })

    it('starts over from an empty field when the save is of an older version', () => {
      const old = { ...createEmptyBattle('Agguato'), phase: 'preparation' }
      const storage = memoryStorage({
        [BATTLE_STORAGE_KEY]: JSON.stringify({ state: { battle: old }, version: 14 }),
      })
      expect(createBattleStore({ storage }).getState().battle).toEqual(createEmptyBattle())
    })
  })
})
