import { render, screen, waitFor, within } from '@testing-library/react'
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
  planTravel,
  startDay,
  tellDay,
  WALK_SECONDS,
  withPicture,
  type LiveTravel,
  type ShowState,
  type WorldMap,
  type WorldParty,
} from '@/domain'
import { MARKER_WAY, markerLoader } from '@/effects'
import { DEFAULT_THEME, STYLES } from '@/shared/theme/theme'
import { setTheme } from '@/shared/theme/themeStore'

import { ProgramScreen } from '../program/ProgramScreen'
import { routePoint } from './route'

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

  // No graphics card here: what is drawn in its place must cover the map all the same.
  it('hides the map under the fog, with its names, but not the grid nor the levels', () => {
    const texts = [createMapText('a', 'Mare', { x: 300, y: 400, sizePx: 50 })]
    const place = { mapId: 'terre', x: 1100, y: 900 }
    const party = { marker: 'ship', place, left: false } as const
    const before = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

    const { unmount } = show(open({ texts, showFog: true }, party))
    const fog = screen.getByTestId('map-fog')
    expect(fog.dataset.style).toBe('mist')
    const cover = fog.parentElement!.querySelector('g[mask] rect')!
    expect(cover).toHaveAttribute('width', '2048')
    expect(before(screen.getByTestId('map-text'), fog)).toBe(true)
    expect(before(fog, screen.getByTestId('map-grid'))).toBe(true)
    expect(before(fog, screen.getByTestId('map-party'))).toBe(true)
    unmount()

    // Over the colours of the levels, where they fade with the distance.
    show(open({ texts, showFog: true, showLevels: true, cells: { '3,3': 4 } }, party))
    const text = screen.getByTestId('map-text')
    expect(before(screen.getByTestId('map-level-veryHigh'), text)).toBe(true)
    expect(text.closest('g[mask]')).not.toBeNull()
  })

  it('has no fog until the GM wants it', () => {
    show(open())
    expect(screen.queryByTestId('map-fog')).toBeNull()
  })

  it('has the party in the middle of its cell, 80 pixels or as large as the cell', () => {
    const grid = { ...withPicture(createWorldMap('x'), terre).grid, shape: 'square' } as const
    const party = {
      marker: 'ship',
      place: { mapId: 'terre', x: 1100, y: 900 },
      left: false,
    } as const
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

  it.each(['ship', 'airship'] as const)(
    'the %s has a way of its own to cross a cell',
    async (id) => {
      const { meta } = await markerLoader(`${id}-going`)!()
      const { width, height, origin } = MARKER_WAY
      expect(meta).toMatchObject({ size: [width, height], origin, loop: false })
      expect(meta.duration).toBe(WALK_SECONDS[id])
    },
  )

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

describe('a journey on the player screen', () => {
  const party = {
    marker: 'ship',
    place: { mapId: 'terre', x: 1050, y: 750 },
    left: false,
  } as const
  const grid = {
    ...withPicture(createWorldMap('x'), terre).grid,
    shape: 'square',
    size: 100,
  } as const
  const cells = [1050, 950, 850].map((x) => ({ x, y: 750 }))
  const planned: LiveTravel = { ...planTravel('terre', cells[0]!, false), cells }
  const ground = { grid, cells: { '9,7': 2, '8,7': BLOCKED_CELL } }
  const during = (travel: LiveTravel, patch: Partial<WorldMap> = {}) => ({
    ...open({ grid, ...patch }, party),
    travel,
  })

  it('shows the path while the GM chooses it, and no roll yet', () => {
    show(during(planned))
    expect(screen.getByTestId('travel-route')).toBeInTheDocument()
    expect(screen.getAllByTestId('travel-dash')).toHaveLength(7)
    expect(screen.queryByTestId('travel-roll')).toBeNull()
  })

  it('tells the day and the die, with the difficulties hidden too', () => {
    show(during(startDay(planned, 1, ground)))
    const roll = screen.getByRole('region', { name: 'Viaggio del party' })
    expect(roll).toHaveTextContent('Giorno 1 di 2')
    expect(roll).toHaveTextContent('d10')
    expect(roll).toHaveTextContent('Medio')
  })

  it('has no die for a cell nobody can cross', () => {
    show(during(startDay(planned, 2, ground)))
    const roll = screen.getByTestId('travel-roll')
    expect(roll).toHaveTextContent('Impraticabile')
    expect(roll.textContent).not.toMatch(/d\d/)
  })

  it('the roll is on the other side of the party', () => {
    const { unmount } = show(during(startDay(planned, 1, ground)))
    expect(screen.getByTestId('travel-roll').dataset.side).toBe('right')
    unmount()
    const far = [1950, 1850].map((x) => ({ x, y: 750 }))
    show(during(startDay({ ...planned, cells: far }, 1, ground)))
    expect(screen.getByTestId('travel-roll').dataset.side).toBe('left')
  })

  it('says how it went only once the party is there', async () => {
    show(during(tellDay(startDay(planned, 1, ground), 'danger', Date.now(), 0.1)))
    expect(screen.queryByTestId('travel-outcome')).toBeNull()
    await waitFor(() => expect(screen.getByText('Pericolo!')).toBeInTheDocument())
  })

  it('the ship looks where it goes', () => {
    show(during(startDay(planned, 1, ground)))
    expect(screen.getByTestId('map-party').dataset.left).toBe('true')
  })

  it('on another map there is none of it', () => {
    show(during({ ...startDay(planned, 1, ground), mapId: 'isole' }))
    expect(screen.queryByTestId('travel-route')).toBeNull()
    expect(screen.queryByTestId('travel-roll')).toBeNull()
  })

  it('the line goes through the middle of every cell, and back over itself', () => {
    const there = [...cells, cells[1]!]
    there.forEach((cell, i) => expect(routePoint(there, i)).toMatchObject(cell))
    const { x, y } = routePoint(cells, 0.5)
    expect(x).toBeGreaterThan(950)
    expect(x).toBeLessThan(1050)
    expect(y).toBe(750)
  })
})
