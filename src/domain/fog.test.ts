import { describe, expect, it } from 'vitest'

import { DEFAULT_FOG, FogSchema, markCells, resolveFog } from './fog'
import { cellAt } from './mapGrid'
import { DEFAULT_SHOW_DEFAULTS } from './showDefaults'
import { createWorldMap, resolveMap, withGrid, withPicture, type WorldMap } from './worldMap'

const picture = { assetId: 'mappa.png', width: 1000, height: 1000 }
const worldMap = (patch: Partial<WorldMap> = {}): WorldMap => {
  const map = createWorldMap('Terre note')
  const times = { createdAt: 0, updatedAt: 0 }
  return { ...map, ...withPicture(map, picture), id: 'terre', ...times, ...patch }
}
const party = (mapId: string) =>
  ({ marker: 'ship', place: { mapId, x: 300, y: 200 }, left: false }) as const

describe('the fog of a map', () => {
  it('never ends in a cut: it thickens over a cell at least', () => {
    expect(FogSchema.safeParse(DEFAULT_FOG).success).toBe(true)
    expect(FogSchema.safeParse({ ...DEFAULT_FOG, fade: 0 }).success).toBe(false)
  })

  it('marks cells by hand, and gives them back to the party', () => {
    const marks = markCells({}, ['0,0', '1,0'], 'open')
    expect(marks).toEqual({ '0,0': 'open', '1,0': 'open' })
    expect(markCells(marks, ['0,0'], null)).toEqual({ '1,0': 'open' })
    expect(markCells(marks, ['1,0'], 'open')).toBe(marks)
  })

  it('leaves clear the cells of the journeys, but not those the GM covered', () => {
    const land = {
      fog: DEFAULT_FOG,
      marks: { '5,5': 'open', '1,0': 'closed' },
      visited: { '0,0': true, '1,0': true },
    } as const
    const at = { x: 3, y: 4 }
    expect(resolveFog(land, at)).toMatchObject({ open: ['5,5', '0,0'], closed: ['1,0'], at })
    const forgetful = { ...land, fog: { ...DEFAULT_FOG, keep: false } }
    expect(resolveFog(forgetful, null)).toMatchObject({ open: ['5,5'], at: null })
  })

  it('reaches the players only when shown, and knows of a party they do not see', () => {
    const on = (patch: Partial<WorldMap>, mapId = 'terre') =>
      resolveMap(worldMap(patch), DEFAULT_SHOW_DEFAULTS, undefined, party(mapId))!
    expect(on({}).fog).toBeNull()
    const hidden = on({ showFog: true, showParty: false })
    expect(hidden.party).toBeNull()
    expect(hidden.fog?.at).toEqual({ x: 300, y: 200 })
    expect(on({ showFog: true }, 'altrove').fog?.at).toBeNull()
  })

  it('keeps marked and visited cells on their places when the grid changes', () => {
    const map = worldMap()
    const key = cellAt(map.grid, { x: 500, y: 500 }).key
    const land = { ...map, marks: { [key]: 'closed' as const }, visited: { [key]: true as const } }
    const next = withGrid(land, { ...map.grid, size: map.grid.size / 2 })
    const now = cellAt(next.grid, { x: 500, y: 500 }).key
    expect(next.marks[now]).toBe('closed')
    expect(next.visited[now]).toBe(true)
  })
})
