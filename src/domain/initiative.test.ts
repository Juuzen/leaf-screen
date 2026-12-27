import { describe, expect, it } from 'vitest'

import type { Action } from './action'
import { createEmptyBattle, type BattleState } from './battle'
import { createCombatant, type Side } from './combatant'
import { applyCommand, type BattleCommand } from './commands'
import { currentSide, turnBlock, turnOrder } from './initiative'
import { createProfile } from './profile'
import { combatantFromUnit, createUnit, turnsOf, UnitSchema } from './unit'

const fighter = (id: string, side: Side, turns = 1) =>
  createCombatant({ id, name: id, side, maxHp: 20, turns })

/** Four allies against two soldiers and a champion with three turns. */
function battle(first: Side | null = 'ally'): BattleState {
  const state: BattleState = {
    ...createEmptyBattle('Test'),
    phase: 'active',
    combatants: [
      ...['p1', 'p2', 'p3', 'p4'].map((id) => fighter(id, 'ally')),
      fighter('s1', 'enemy'),
      fighter('s2', 'enemy'),
      fighter('champ', 'enemy', 3),
    ],
  }
  return first ? run(state, { type: 'SET_INITIATIVE', first }) : state
}

function run(state: BattleState, ...commands: BattleCommand[]): BattleState {
  return commands.reduce((s, command) => {
    const result = applyCommand(s, command)
    if (!result.ok) throw new Error(result.error.message)
    return result.state
  }, state)
}

const turn = (id: string): BattleCommand => ({ type: 'TAKE_TURN', id })
const turns = (state: BattleState, ids: string) => run(state, ...ids.split(' ').map(turn))
const ko = (id: string): BattleCommand => ({ type: 'SET_HP', id, hp: 0 })

/** The order as the GM would write it: names for the turns taken, P or N for those to come. */
const written = (state: BattleState) =>
  turnOrder(state)
    .map(({ side, id }) => id ?? (side === 'ally' ? 'P' : 'N'))
    .join(' ')

describe('turnOrder', () => {
  it('alternates from whoever won, and the larger side goes on alone', () => {
    expect(written(battle('ally'))).toBe('P N P N P N P N N')
    expect(written(battle('enemy'))).toBe('N P N P N P N P N')
  })

  it('is empty until the initiative is decided', () => {
    expect(turnOrder(battle(null))).toEqual([])
    expect(currentSide(battle(null))).toBeNull()
  })

  it('shows who took each turn, and whose turn it is', () => {
    const state = turns(battle(), 'p2 champ')
    expect(written(state)).toBe('p2 champ P N P N P N N')
    expect(currentSide(state)).toBe('ally')
  })

  it('drops the turns a fallen champion had left, at once', () => {
    const state = run(turns(battle(), 'p1 champ'), ko('champ'))
    expect(written(state)).toBe('p1 champ P N P N P')
  })

  it('alternates again what is left when somebody joins', () => {
    const joined = run(turns(battle(), 'p1 s1'), {
      type: 'ADD_COMBATANT',
      combatant: { id: 'p5', name: 'p5', side: 'ally', maxHp: 20 },
    })
    expect(written(joined)).toBe('p1 s1 P N P N P N P N')
  })

  it('gives back their turn to those who get up again', () => {
    const down = run(battle(), ko('p4'))
    expect(written(down)).toBe('P N P N P N N N')
    expect(written(run(down, { type: 'SET_HP', id: 'p4', hp: 5 }))).toBe('P N P N P N P N N')
  })

  it('keeps the turn of somebody who has left the field', () => {
    const state = run(turns(battle(), 'p1 s1'), { type: 'REMOVE_COMBATANT', id: 's1' })
    expect(written(state)).toBe('p1 s1 P N P N P N N')
  })
})

describe('turnBlock', () => {
  it('lets act only the side whose turn it is, and only who has turns left', () => {
    const state = turns(battle(), 'p1 champ')
    expect(turnBlock(state, 'p2')).toBeNull()
    expect(turnBlock(state, 's1')).toBe('otherSide')
    expect(turnBlock(state, 'p1')).toBe('finished')
    expect(turnBlock(run(state, ko('p3')), 'p3')).toBe('down')
  })

  it('counts every turn of a champion', () => {
    const state = turns(battle(), 'p1 champ p2 champ p3')
    expect(turnBlock(state, 'champ')).toBeNull()
    expect(turnBlock(turns(state, 'champ p4'), 'champ')).toBe('finished')
  })
})

describe('the round', () => {
  const almostOver = () => turns(battle(), 'p1 s1 p2 s2 p3 champ p4 champ')

  it('starts over by itself after the last turn, in the same order', () => {
    const state = turns(almostOver(), 'champ')
    expect(state.initiative).toMatchObject({ first: 'ally', round: 2, taken: [] })
    expect(state.initiative?.lastRound).toHaveLength(9)
    expect(written(state)).toBe('P N P N P N P N N')
  })

  it('is over too when whoever was left to act falls', () => {
    expect(run(almostOver(), ko('champ')).initiative).toMatchObject({ round: 2, taken: [] })
  })

  it('does not count joiners until they have a turn to take', () => {
    const next = run(turns(almostOver(), 'champ'), {
      type: 'ADD_COMBATANT',
      combatant: { id: 's3', name: 's3', side: 'enemy', maxHp: 20 },
    })
    expect(written(next)).toBe('P N P N P N P N N N')
  })
})

describe('commands', () => {
  const strike = (actorId: string | null, id: string, amount = 1): Action => ({
    actorId,
    name: 'Colpo',
    effect: null,
    soundAssetId: null,
    mpCost: 0,
    targets: [{ id, change: { kind: 'damage', amount }, addStatuses: [], removeStatuses: [] }],
  })
  const act = (action: Action, takesTurn = true): BattleCommand => ({
    type: 'PERFORM_ACTION',
    action,
    takesTurn,
  })

  it('an action takes the turn of who acts, when asked to', () => {
    expect(written(run(battle(), act(strike('p1', 's1'))))).toBe('p1 N P N P N P N N')
    expect(written(run(battle(), act(strike('p1', 's1'), false)))).toBe('P N P N P N P N N')
  })

  it('out of turn the action is done and the tracker stays where it is', () => {
    const state = run(battle(), act(strike('s1', 'p1')))
    expect(state.combatants[0]?.hp).toBe(19)
    expect(state.initiative?.taken).toEqual([])
    const again = run(turns(battle(), 'p1 s1'), act(strike('p1', 's1')))
    expect(again.initiative?.taken).toHaveLength(2)
  })

  it('the GM acting alone never touches it', () => {
    expect(run(battle(), act(strike(null, 's1'))).initiative?.taken).toEqual([])
  })

  it('the last blow of the round takes its turn before the round is over', () => {
    const state = turns(battle(), 'p1 s1 p2 s2 p3 champ p4 champ')
    const next = run(state, act(strike('champ', 'p1', 20)))
    expect(next.initiative?.round).toBe(2)
    expect(next.initiative?.lastRound?.at(-1)).toEqual({ side: 'enemy', id: 'champ' })
    expect(written(next)).toBe('P N P N P N N N')
  })

  it('an actor can act on nobody; without an actor a target is needed', () => {
    expect(written(run(battle(), act({ ...strike('p1', 's1'), targets: [] })))).toBe(
      'p1 N P N P N P N N',
    )
    const empty = applyCommand(battle(), act({ ...strike(null, 's1'), targets: [] }))
    expect(empty).toMatchObject({ ok: false, error: { code: 'INVALID_ACTION' } })
  })

  it('TAKE_TURN does nothing for who cannot take it', () => {
    const state = battle()
    expect(run(state, turn('s1'))).toBe(state)
    expect(applyCommand(state, turn('ghost'))).toMatchObject({
      ok: false,
      error: { code: 'COMBATANT_NOT_FOUND' },
    })
  })

  it('FREE_LAST_TURN empties the last place, also of the round just over', () => {
    const free: BattleCommand = { type: 'FREE_LAST_TURN' }
    const one = turns(battle(), 'p1 s1')
    expect(written(run(one, free))).toBe('p1 N P N P N P N N')
    const over = turns(battle(), 'p1 s1 p2 s2 p3 champ p4 champ champ')
    const back = run(over, free)
    expect(back.initiative).toMatchObject({ round: 1, lastRound: null })
    expect(written(back)).toBe('p1 s1 p2 s2 p3 champ p4 champ N')
    const fresh = battle()
    expect(run(fresh, free)).toBe(fresh)
  })

  it('SET_INITIATIVE starts from the first round, or takes the tracker away', () => {
    const state = run(turns(battle(), 'p1'), { type: 'SET_INITIATIVE', first: 'enemy' })
    expect(state.initiative).toEqual({ first: 'enemy', round: 1, taken: [], lastRound: null })
    expect(run(state, { type: 'SET_INITIATIVE', first: null }).initiative).toBeNull()
  })

  it('SET_INITIATIVE needs a battle in progress, and the end of the encounter clears it', () => {
    const preparing = createEmptyBattle()
    expect(applyCommand(preparing, { type: 'SET_INITIATIVE', first: 'ally' })).toMatchObject({
      ok: false,
      error: { code: 'BATTLE_NOT_ACTIVE' },
    })
    expect(run(battle(), { type: 'END_ENCOUNTER' }).initiative).toBeNull()
  })
})

describe('turnsOf', () => {
  const enemy = (rank: ReturnType<typeof createProfile>['rank']) =>
    createUnit({
      id: 'u',
      kind: 'enemy',
      name: 'Orco',
      maxHp: 10,
      turns: 5,
      profile: { ...createProfile(), rank },
    })

  it('comes from the rank, whatever the field says', () => {
    expect(turnsOf(enemy('soldier'))).toBe(1)
    expect(turnsOf(enemy('elite'))).toBe(2)
    expect(turnsOf(enemy('champion3'))).toBe(3)
  })

  it('without a profile is what the GM typed; one on older sheets', () => {
    const plain = createUnit({ id: 'u', kind: 'enemy', name: 'Orco', maxHp: 10, turns: 2 })
    expect(turnsOf(plain)).toBe(2)
    expect(combatantFromUnit(plain, 'c')).toMatchObject({ turns: 2 })
    const { turns: _none, ...older } = plain
    expect(UnitSchema.parse(older).turns).toBe(1)
  })

  it('follows the sheet on the field', () => {
    const state = run(battle(), {
      type: 'DEPLOY',
      combatants: [combatantFromUnit(enemy('elite'), 'e1')],
    })
    const sheet = {
      name: 'Orco',
      maxHp: 10,
      maxMp: 0,
      spriteAssetId: null,
      portraitAssetId: null,
      turns: 1,
    }
    const synced = run(state, { type: 'SYNC_UNIT', unitId: 'u', previousName: 'Orco', sheet })
    expect(synced.combatants.at(-1)?.turns).toBe(1)
  })
})
