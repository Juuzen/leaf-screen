import { describe, expect, it } from 'vitest'

import { defaultSelection, keepInside, stepInGrid } from './regiaModel'

describe('keepInside', () => {
  const list = { left: 100, top: 50, width: 400, height: 300 }
  const item = { left: 200, top: 100, width: 100, height: 80 }

  it('leaves alone a move within the list', () => {
    expect(keepInside({ x: 30, y: -20 }, item, list)).toEqual({ x: 30, y: -20 })
  })

  it('stops at each edge of the list', () => {
    expect(keepInside({ x: 900, y: 900 }, item, list)).toEqual({ x: 200, y: 170 })
    expect(keepInside({ x: -900, y: -900 }, item, list)).toEqual({ x: -100, y: -50 })
  })
})

describe('defaultSelection', () => {
  const scenes = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]

  it('picks the scene after the one on air', () => {
    expect(defaultSelection(scenes, 'a')?.id).toBe('b')
    expect(defaultSelection(scenes, 'b')?.id).toBe('c')
  })

  it('otherwise the first one not on air', () => {
    expect(defaultSelection(scenes, null)?.id).toBe('a')
    expect(defaultSelection(scenes, 'elsewhere')?.id).toBe('a')
    expect(defaultSelection(scenes, 'c')?.id).toBe('a')
  })

  it('has nothing to pick when the only scene is on air, or there is none', () => {
    expect(defaultSelection([{ id: 'a' }], 'a')).toBeNull()
    expect(defaultSelection([], null)).toBeNull()
  })
})

describe('stepInGrid', () => {
  it('walks a grid by columns and rows, stopping at the edges', () => {
    // 7 scenes in 3 columns: 0 1 2 / 3 4 5 / 6
    expect(stepInGrid(1, 'right', 7, 3)).toBe(2)
    expect(stepInGrid(1, 'down', 7, 3)).toBe(4)
    expect(stepInGrid(4, 'up', 7, 3)).toBe(1)
    expect(stepInGrid(0, 'left', 7, 3)).toBe(0)
    expect(stepInGrid(5, 'down', 7, 3)).toBe(5)
    expect(stepInGrid(6, 'right', 7, 3)).toBe(6)
  })

  it('starts from the first scene when nothing is selected', () => {
    expect(stepInGrid(-1, 'down', 7, 3)).toBe(0)
    expect(stepInGrid(-1, 'left', 0, 3)).toBeNull()
  })
})
