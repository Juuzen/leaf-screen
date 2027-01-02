import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { AssetResolverProvider } from '@/app/assets/AssetResolverProvider'
import {
  applyShowCommand,
  BLOCKED_CELL,
  createEmptyBattle,
  createEmptyShow,
  createMapText,
  createWorldMap,
  DEFAULT_SHOW_DEFAULTS,
  PARTY_MARKERS,
  resolveMap,
  WHOLE_MAP,
  withPicture,
  type ShowState,
  type WorldMap,
  type WorldParty,
} from '@/domain'
import { markerLoader } from '@/effects'
import { DEFAULT_THEME, STYLES } from '@/shared/theme/theme'
import { setTheme } from '@/shared/theme/themeStore'

import { ProgramScreen } from '../program/ProgramScreen'

const terre = { assetId: 'terre.png', width: 2048, height: 1536 }
const files = (id: string) => ({ url: `blob:${id}`, kind: 'image' }) as const

function open(patch: Partial<WorldMap> = {}, party?: WorldParty): ShowState {
  const base = createWorldMap('Terre note')
  const map = {
    ...base,
    ...withPicture(base, terre),
    id: 'terre',
    createdAt: 0,
    updatedAt: 0,
    ...patch,
  }
  const snapshot = resolveMap(map, DEFAULT_SHOW_DEFAULTS, undefined, party)!
  return applyShowCommand(createEmptyShow(), { type: 'OPEN_MAP', map: snapshot, view: WHOLE_MAP })
}
const show = (state: ShowState) =>
  render(
    <AssetResolverProvider resolver={files}>
      <ProgramScreen battle={createEmptyBattle()} show={state} />
    </AssetResolverProvider>,
  )

beforeEach(() => setTheme(DEFAULT_THEME))

describe('a map on the player screen', () => {
  it('shows the picture, the grid and the name, and neither levels nor notes', () => {
    show(open({ cells: { '3,3': 4, '4,4': BLOCKED_CELL }, description: 'un segreto' }))
    expect(screen.getByTestId('map-layer')).toBeInTheDocument()
    expect(screen.getByTestId('map-grid')).toBeInTheDocument()
    expect(screen.queryByTestId('map-level-veryHigh')).toBeNull()
    expect(screen.queryByTestId('map-cross')).toBeNull()
    expect(screen.queryByText('Tiri di Viaggio')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Terre note' })).toBeInTheDocument()
    expect(screen.queryByText(/segreto/)).toBeNull()
  })

  it('without grid, levels nor name it is only the picture', () => {
    show(open({ showGrid: false, showName: false }))
    expect(screen.queryByText('Terre note')).toBeNull()
    expect(screen.queryByTestId('map-grid')).toBeNull()
  })

  it('with the levels come the colours, the crosses and the legend', () => {
    show(open({ showLevels: true, showGrid: false, cells: { '3,3': 4, '4,4': BLOCKED_CELL } }))
    expect(screen.getByTestId('map-grid')).toBeInTheDocument()
    expect(screen.getByTestId('map-level-veryHigh')).toHaveAttribute('fill', '#47107a')
    // The lowest level shows the map as it is, until the GM colours it.
    expect(screen.queryByTestId('map-level-minimal')).toBeNull()
    expect(screen.getAllByTestId('map-cross')).toHaveLength(1)
    const legend = within(screen.getByRole('region', { name: 'Tiri di Viaggio' }))
    expect(legend.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Minimod6',
      'Bassod8',
      'Mediod10',
      'Altod12',
      'Molto altod20',
      'Impraticabile',
    ])
  })

  it('the legend names impassable places only where there are some', () => {
    show(open({ showLevels: true, tintLowest: true }))
    expect(screen.getByTestId('map-level-minimal')).toBeInTheDocument()
    expect(screen.queryByText('Impraticabile')).toBeNull()
  })

  it('writes its texts line by line, straight or on a curve', () => {
    const sea = createMapText('a', 'Mare\ndi Ponente', { x: 300, y: 400, sizePx: 50 })
    const cove = { ...sea, id: 'b', text: 'Cala', curve: -60, rotation: 30, opacity: 50 }
    const { container } = show(open({ texts: [sea, cove, { ...sea, id: 'c', visible: false }] }))
    const [straight, curved, ...others] = screen.getAllByTestId('map-text')
    expect(others).toEqual([])
    expect(straight).toHaveAttribute('transform', 'translate(300 400) rotate(0)')
    expect([...straight!.querySelectorAll('text')].map((t) => t.textContent)).toEqual([
      'Mare',
      'di Ponente',
    ])
    expect(curved).toHaveAttribute('transform', 'translate(300 400) rotate(30)')
    expect(curved).toHaveAttribute('opacity', '0.5')
    const path = curved!.querySelector('path')!
    expect(curved!.querySelector('textPath')).toHaveAttribute('href', `#${path.id}`)
    expect(path.getAttribute('d')).toMatch(/^M[-\d.]+ [-\d.]+A[-\d. ]+$/)
    expect(container.querySelectorAll('textPath')).toHaveLength(1)
  })

  it('has the party in the middle of its cell, 80 pixels or as large as the cell', () => {
    const grid = { ...withPicture(createWorldMap('x'), terre).grid, shape: 'square' } as const
    const party = { marker: 'ship', place: { mapId: 'terre', x: 1100, y: 900 } } as const
    // The whole picture is as high as the screen: 1536 of its pixels on 1080.
    const placed = (size: number) => {
      const { unmount } = show(open({ grid: { ...grid, size, offsetX: 0, offsetY: 0 } }, party))
      const marker = screen.getByTestId('map-party')
      expect(marker.dataset.marker).toBe('ship')
      const { left, top, width } = marker.style
      unmount()
      return [left, top, width].map((v) => Number.parseFloat(v)) as [number, number, number]
    }
    const [left, top, width] = placed(128)
    expect(left).toBeCloseTo(((240 + 1088 * (1080 / 1536)) / 1920) * 100)
    expect(top).toBeCloseTo((960 / 1536) * 100)
    expect(width).toBeCloseTo((80 / 1920) * 100)
    // 180 on the screen: the nearest whole number of its 40 pixels.
    expect(placed(256)[2]).toBeCloseTo((200 / 1920) * 100)
  })

  it.each(PARTY_MARKERS)('has a drawing for the marker "%s"', async (marker) => {
    const { meta } = await markerLoader(marker)!()
    expect(meta).toMatchObject({ size: [40, 40], loop: true })
  })

  it.each(STYLES.flatMap((style) => (['soft', 'pixel'] as const).map((f) => [style, f] as const)))(
    'the cross has a shape of its own in the style %s, %s',
    (style, finish) => {
      setTheme({ ...DEFAULT_THEME, style, finish })
      const { container } = show(open({ showLevels: true, cells: { '4,4': BLOCKED_CELL } }))
      const shapes = [...container.querySelectorAll('defs path')].map((p) => p.getAttribute('d')!)
      expect(shapes.length).toBeGreaterThan(0)
      for (const d of shapes) expect(d).toMatch(/^M[-\d]/)
    },
  )

  // With `evenodd`, a leaf lying over its arm cuts a hole in it.
  it.each(STYLES)('the parts of the cross add up where they overlap, style %s', (style) => {
    setTheme({ ...DEFAULT_THEME, style })
    const { container } = show(open({ showLevels: true, cells: { '4,4': BLOCKED_CELL } }))
    expect(container.querySelector('defs path[fill-rule="evenodd"]')).toBeNull()
  })
})
