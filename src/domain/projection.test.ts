import { describe, expect, it } from 'vitest'

import { createEmptyBattle, type BattleState } from './battle'
import { createCombatant } from './combatant'
import { applyCommand, type BattleCommand } from './commands'
import { startEncounterCommand } from './encounter.test-utils'
import { projectEventsForPlayers, projectForPlayers } from './projection'

function battle(phase: BattleState['phase']): BattleState {
  return {
    ...createEmptyBattle(),
    phase,
    combatants: [
      createCombatant({ id: 'hero', name: 'Hero', side: 'ally', maxHp: 30 }),
      createCombatant({ id: 'orc', name: 'Orc', side: 'enemy', maxHp: 30 }),
    ],
  }
}

function step(state: BattleState, command: BattleCommand) {
  const result = applyCommand(state, command)
  if (!result.ok) throw new Error(result.error.message)
  return projectEventsForPlayers(result.events, result.state)
}

describe('projectForPlayers', () => {
  it('sends no combatant at all until the fighters come in', () => {
    for (const phase of ['idle', 'intro'] as const) {
      const projected = projectForPlayers(battle(phase))
      expect(projected.combatants).toEqual([])
      expect(projected.phase).toBe(phase)
      expect(projected.presentation).toEqual(battle(phase).presentation)
    }
  })

  it('shows everything once the battle is active', () => {
    const active = battle('active')
    expect(projectForPlayers(active)).toBe(active)
  })
})

describe('projectEventsForPlayers', () => {
  it('drops every combatant event with no battle on, party included', () => {
    expect(step(battle('idle'), { type: 'DAMAGE', id: 'orc', amount: 5 })).toEqual([])
    expect(step(battle('idle'), { type: 'DAMAGE', id: 'hero', amount: 5 })).toEqual([])
    expect(
      step(battle('idle'), {
        type: 'ADD_COMBATANT',
        combatant: { id: 'gob', name: 'Goblin', side: 'enemy', maxHp: 10 },
      }),
    ).toEqual([])
  })

  it('keeps battle-level events with no battle on', () => {
    expect(
      step(battle('idle'), { type: 'SET_BACKGROUND', assetId: 'forest' }).map((e) => e.type),
    ).toEqual(['BACKGROUND_CHANGED'])
  })

  it('lets everything through when active, except the full-state load event', () => {
    expect(step(battle('active'), { type: 'DAMAGE', id: 'orc', amount: 5 })).toHaveLength(1)
    expect(step(battle('active'), { type: 'LOAD_BATTLE', state: battle('active') })).toEqual([])
  })

  it('announces the start and the end of the battle', () => {
    expect(step(battle('idle'), startEncounterCommand())).toEqual([{ type: 'BATTLE_STARTED' }])
    const victory = { kind: 'victory', text: '' } as const
    expect(step(battle('active'), { type: 'END_BATTLE', outcome: victory, now: 0 })).toEqual([
      { type: 'BATTLE_ENDED', outcome: victory },
    ])
    expect(step(battle('active'), { type: 'END_ENCOUNTER' })).toEqual([
      { type: 'ENCOUNTER_ENDED', removedIds: ['hero', 'orc'] },
    ])
  })

  it('keeps showing the field after the battle ends, until the scene does', () => {
    const ended = {
      ...battle('active'),
      phase: 'ended' as const,
      outcome: { kind: 'flee' as const, text: '' },
      closesAt: 10_000,
    }
    expect(projectForPlayers(ended).combatants).toHaveLength(2)
    expect(step(ended, { type: 'DAMAGE', id: 'orc', amount: 5 })).toHaveLength(1)
  })
})
