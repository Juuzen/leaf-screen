import { describe, expect, it } from 'vitest'

import { centreMap, MAX_MAP_ZOOM, panMap, placeMap, WHOLE_MAP, zoomMap } from './mapView'

const frame = { width: 1920, height: 1080 }
const picture = { width: 2048, height: 1536 }

describe('the view of a map', () => {
  it('whole, is centred with room at its sides', () => {
    expect(placeMap(frame, picture, WHOLE_MAP)).toEqual({
      left: 240,
      top: 0,
      width: 1440,
      height: 1080,
    })
    expect(panMap(frame, picture, WHOLE_MAP, { x: 300, y: 300 })).toEqual(WHOLE_MAP)
  })

  it('zooms on a point, which stays where it is', () => {
    const at = { x: 1200, y: 400 }
    const partAt = (view: typeof WHOLE_MAP) => {
      const p = placeMap(frame, picture, view)
      return [(at.x - p.left) / p.width, (at.y - p.top) / p.height]
    }
    const view = zoomMap(frame, picture, WHOLE_MAP, 3, at)
    expect(view.zoom).toBe(3)
    partAt(view).forEach((part, i) => expect(part).toBeCloseTo(partAt(WHOLE_MAP)[i]!))
  })

  it('brings a place to the middle, as far as the edges let it', () => {
    const middle = { x: 700, y: 500 }
    const view = centreMap(frame, picture, middle, 3)
    const { left, top, width, height } = placeMap(frame, picture, view)
    expect(left + (middle.x / picture.width) * width).toBeCloseTo(960)
    expect(top + (middle.y / picture.height) * height).toBeCloseTo(540)
    expect(placeMap(frame, picture, centreMap(frame, picture, { x: 0, y: 0 }, 3))).toMatchObject({
      left: 0,
      top: 0,
    })
  })

  it('never shows beyond the edges, and comes back from them at once', () => {
    const view = panMap(frame, picture, { ...WHOLE_MAP, zoom: 4 }, { x: 99999, y: 99999 })
    expect(placeMap(frame, picture, view)).toMatchObject({ left: 0, top: 0 })
    const back = panMap(frame, picture, view, { x: -10, y: -20 })
    expect(placeMap(frame, picture, back).left).toBeCloseTo(-10)
    expect(placeMap(frame, picture, back).top).toBeCloseTo(-20)
  })

  it('stays between the whole map and the largest zoom', () => {
    expect(zoomMap(frame, picture, WHOLE_MAP, 0.1)).toEqual(WHOLE_MAP)
    expect(zoomMap(frame, picture, WHOLE_MAP, 99).zoom).toBe(MAX_MAP_ZOOM)
  })
})
