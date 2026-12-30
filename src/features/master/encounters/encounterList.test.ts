import { describe, expect, it } from 'vitest'

import { filterEncounters, PAGE_SIZE, pageOf } from './encounterList'

const rows = [
  { name: 'Agguato al molo', labels: ['Porto', 'Notte'] },
  { name: 'Cripta', labels: ['Notte'] },
  { name: 'Zuffa al Molo', labels: [] },
]
const names = (query: string, labels: string[]) =>
  filterEncounters(rows, query, labels).map((r) => r.name)

describe('filterEncounters', () => {
  it('finds by part of the name, whatever the capitals', () => {
    expect(names('  MOLO ', [])).toEqual(['Agguato al molo', 'Zuffa al Molo'])
    expect(names('', [])).toHaveLength(3)
  })

  it('keeps those with every chosen label, together with the name', () => {
    expect(names('', ['notte'])).toEqual(['Agguato al molo', 'Cripta'])
    expect(names('', ['Notte', 'Porto'])).toEqual(['Agguato al molo'])
    expect(names('cripta', ['Porto'])).toEqual([])
  })
})

describe('pageOf', () => {
  const many = Array.from({ length: PAGE_SIZE * 2 + 1 }, (_, i) => i)

  it('cuts the rows in pages', () => {
    expect(pageOf(many, 0)).toEqual({ rows: many.slice(0, PAGE_SIZE), page: 0, pages: 3 })
    expect(pageOf(many, 2)).toEqual({ rows: [PAGE_SIZE * 2], page: 2, pages: 3 })
    expect(pageOf(many.slice(0, PAGE_SIZE), 0).pages).toBe(1)
  })

  it('falls back to the last page when the rows got fewer', () => {
    expect(pageOf(many.slice(0, PAGE_SIZE * 2), 2)).toMatchObject({ page: 1, pages: 2 })
    expect(pageOf([], 4)).toEqual({ rows: [], page: 0, pages: 1 })
  })
})
