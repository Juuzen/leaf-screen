import { describe, expect, it } from 'vitest'

import {
  cellAt,
  cellsBetween,
  cellsOf,
  cellsPath,
  defaultGrid,
  GRID_SHAPES,
  MAX_MAP_CELLS,
  minCellSize,
  resampleCells,
  type MapGrid,
} from './mapGrid'

const picture = { width: 2048, height: 1536 }
const grid = (patch: Partial<MapGrid> = {}): MapGrid => ({ ...defaultGrid(picture), ...patch })

describe('the cells of a grid', () => {
  it('squares start at the corner of the picture and cover it', () => {
    const cells = cellsOf(grid({ shape: 'square', size: 64 }), picture)
    expect(cells).toHaveLength(32 * 24)
    expect(cells[0]).toEqual({ key: '0,0', centre: { x: 32, y: 32 } })
  })

  it.each(GRID_SHAPES)('%s: each point of the picture is in a cell that is drawn', (shape) => {
    const g = grid({ shape, size: 90, offsetX: -37, offsetY: 61 })
    const drawn = new Set(cellsOf(g, picture).map((c) => c.key))
    for (let x = 1; x < picture.width; x += 97) {
      for (let y = 1; y < picture.height; y += 83) {
        expect(drawn).toContain(cellAt(g, { x, y }).key)
      }
    }
  })

  it.each(GRID_SHAPES)('%s: the centre of a cell is in that cell', (shape) => {
    const g = grid({ shape, size: 90, offsetX: 12, offsetY: -50 })
    for (const { key, centre } of cellsOf(g, picture)) expect(cellAt(g, centre).key).toBe(key)
  })

  it.each(GRID_SHAPES)('%s: the smallest cell stays near the most a map holds', (shape) => {
    const cells = cellsOf(grid({ shape, size: minCellSize(picture) }), picture)
    expect(cells.length).toBeLessThan(MAX_MAP_CELLS * 1.25)
  })

  it('draws one closed outline a cell', () => {
    const square = grid({ shape: 'square', size: 10 })
    expect(cellsPath(square, [{ key: '0,0', centre: { x: 5, y: 5 } }])).toBe(
      'M0 0L10 0L10 10L0 10Z',
    )
  })
})

describe('a stroke', () => {
  it('paints every cell it crosses, however fast the pointer', () => {
    const g = grid({ shape: 'square', size: 100 })
    expect(cellsBetween(g, { x: 50, y: 50 }, { x: 450, y: 50 })).toEqual([
      '0,0',
      '1,0',
      '2,0',
      '3,0',
      '4,0',
    ])
  })
})

describe('resampleCells', () => {
  it('keeps what is on each place of the map under another grid', () => {
    const from = grid({ shape: 'square', size: 200 })
    const to = grid({ shape: 'hexFlat', size: 70, offsetX: 20 })
    const next = resampleCells({ '2,3': 4 }, from, to, picture)
    expect(next[cellAt(to, { x: 500, y: 700 }).key]).toBe(4)
    expect(next[cellAt(to, { x: 900, y: 700 }).key]).toBeUndefined()
  })
})
