import { describe, expect, it } from 'vitest'

import { DEFAULT_TRACK_INFO } from './asset'
import { singleTrack, type SceneAudio } from './audio'
import { cellAt } from './mapGrid'
import { createMapText } from './mapText'
import { WHOLE_MAP } from './mapView'
import { createNarrativeScene, type NarrativeScene } from './scene'
import { applyShowCommand, createEmptyShow, resolveLiveScene, type ShowState } from './show'
import { DEFAULT_SHOW_DEFAULTS } from './showDefaults'
import {
  BLOCKED_CELL,
  createWorldMap,
  hasOwnSound,
  paintCells,
  resolveMap,
  withGrid,
  withPicture,
  WorldMapSchema,
  type MapSnapshot,
  type WorldMap,
} from './worldMap'

const picture = { assetId: 'mappa.png', width: 2048, height: 1536 }
const worldMap = (patch: Partial<WorldMap> = {}): WorldMap => {
  const map = createWorldMap('Terre note')
  return {
    ...map,
    ...withPicture(map, picture),
    id: 'terre',
    createdAt: 0,
    updatedAt: 0,
    ...patch,
  }
}

describe('a map of the world', () => {
  it('starts with every cell at the lowest level, the grid shown and the levels hidden', () => {
    const map = WorldMapSchema.parse(worldMap())
    expect(map).toMatchObject({ cells: {}, showGrid: true, showLevels: false, tintLowest: false })
  })

  it('refuses cells and colours that are not', () => {
    const bad = (patch: object) => WorldMapSchema.safeParse({ ...worldMap(), ...patch }).success
    expect(bad({ cells: { '1,2': BLOCKED_CELL } })).toBe(true)
    expect(bad({ cells: { '1,2': BLOCKED_CELL + 1 } })).toBe(false)
    expect(bad({ cells: { here: 1 } })).toBe(false)
    expect(bad({ tints: worldMap().tints.slice(1) })).toBe(false)
  })

  it('stores only the cells that are not of the lowest level', () => {
    const cells = paintCells({}, ['0,0', '1,0'], 3)
    expect(cells).toEqual({ '0,0': 3, '1,0': 3 })
    expect(paintCells(cells, ['0,0'], 0)).toEqual({ '1,0': 3 })
    expect(paintCells(cells, ['1,0'], 3)).toBe(cells)
  })

  it('keeps the levels on their places when the grid changes', () => {
    const map = worldMap()
    const place = { x: 700, y: 700 }
    const cells = { [cellAt(map.grid, place).key]: 4 }
    const next = withGrid({ ...map, cells }, { ...map.grid, shape: 'square', size: 40 })
    expect(next.cells[cellAt(next.grid, place).key]).toBe(4)
    // How the lines look moves nothing.
    expect(withGrid({ ...map, cells }, { ...map.grid, opacity: 10 }).cells).toBe(cells)
  })

  it('a larger copy of the picture keeps the same cells', () => {
    const map = worldMap({ cells: { '3,4': 2 } })
    const next = withPicture(map, { assetId: 'hd.png', width: 4096, height: 3072 })
    expect(next.grid.size).toBe(map.grid.size * 2)
    expect(next.cells).toBe(map.cells)
  })
})

describe('the texts of a map', () => {
  const sea = {
    ...createMapText('mare', 'Mare di Ponente', { x: 300, y: 900, sizePx: 40 }),
    color: '#aaddff',
    rotation: 20,
    visible: false,
  }

  it('a new one looks like the one it follows, but is straight and shown', () => {
    const next = createMapText('b', 'Zefirocca', { x: 5, y: 6, sizePx: 10 }, sea)
    expect(next).toEqual({
      ...sea,
      id: 'b',
      text: 'Zefirocca',
      x: 5,
      y: 6,
      rotation: 0,
      visible: true,
    })
  })

  it('grow with a larger copy of the picture, and stay in a smaller first one', () => {
    const map = worldMap({ texts: [sea] })
    const larger = withPicture(map, { assetId: 'hd.png', width: 4096, height: 3072 })
    expect(larger.texts).toMatchObject([{ x: 600, y: 1800, sizePx: 80 }])
    const none = withPicture(map, null)
    expect(none.texts).toEqual([sea])
    const small = withPicture({ ...map, ...none }, { assetId: 's.png', width: 200, height: 1000 })
    expect(small.texts).toMatchObject([{ x: 200, y: 900, sizePx: 40 }])
  })

  it('a map saved before them has none, and shows its name', () => {
    const { texts: _t, showName: _n, showParty: _p, showTexts: _s, ...rest } = worldMap()
    const { showFog: _f, fog: _o, marks: _m, visited: _v, ...old } = rest
    expect(WorldMapSchema.parse(old)).toEqual(worldMap())
  })
})

describe('resolveMap', () => {
  it('has nothing to show without a picture', () => {
    expect(resolveMap(worldMap({ picture: null }), DEFAULT_SHOW_DEFAULTS)).toBeNull()
  })

  it('tells the players nothing of the levels they do not see', () => {
    const map = worldMap({ cells: { '0,0': 4 }, showGrid: false, description: 'un segreto' })
    const hidden = resolveMap(map, DEFAULT_SHOW_DEFAULTS)
    expect(hidden).toMatchObject({ levels: null, showGrid: false })
    expect(JSON.stringify(hidden)).not.toContain('segreto')
    // The levels bring the grid.
    const shown = resolveMap({ ...map, showLevels: true }, DEFAULT_SHOW_DEFAULTS)
    expect(shown).toMatchObject({ levels: { cells: { '0,0': 4 } }, showGrid: true })
  })

  it('tells them only of the texts they can read', () => {
    const at = { x: 1, y: 1, sizePx: 20 }
    const secret = { ...createMapText('b', 'Covo', at), visible: false }
    const map = worldMap({ texts: [createMapText('a', 'Porto', at), secret] })
    expect(resolveMap(map, DEFAULT_SHOW_DEFAULTS)?.texts).toEqual([map.texts[0]])
    expect(resolveMap({ ...map, showTexts: false }, DEFAULT_SHOW_DEFAULTS)?.texts).toEqual([])
  })

  it('has the party only where it is, when the players see it', () => {
    const party = { marker: 'ship', place: { mapId: 'terre', x: 10, y: 20 }, left: true } as const
    const on = (patch: Partial<WorldMap>) =>
      resolveMap(worldMap(patch), DEFAULT_SHOW_DEFAULTS, undefined, party)?.party
    expect(on({})).toEqual({ marker: 'ship', x: 10, y: 20, left: true })
    expect(on({ showParty: false })).toBeNull()
    expect(on({ id: 'isole' })).toBeNull()
  })
})

// ── On air ───────────────────────────────────────────────────────────────────

const track = { durationMs: 60_000, track: DEFAULT_TRACK_INFO }
const tracks = new Map(['mare', 'viaggio', 'vento'].map((id) => [id, track]))
const wind = {
  ...singleTrack('vento'),
  music: [],
  defaultMusicId: null,
  ambient: [{ id: 'w', assetId: 'vento', settings: {}, pauses: null }],
}
const snapshot = (patch: Partial<WorldMap> = {}): MapSnapshot =>
  resolveMap(worldMap(patch), DEFAULT_SHOW_DEFAULTS, tracks)!
const scene = (audio: SceneAudio = singleTrack('mare')) =>
  resolveLiveScene(
    {
      ...(createNarrativeScene('molo', 'Molo') as NarrativeScene),
      areaId: null,
      order: 0,
      updatedAt: 0,
      audio,
    },
    DEFAULT_SHOW_DEFAULTS,
    tracks,
  )
const env = { random: () => 0.5, now: () => 1000 }
const apply = (state: ShowState, ...commands: Parameters<typeof applyShowCommand>[1][]) =>
  commands.reduce((s, command) => applyShowCommand(s, command, env), state)
const open = (map = snapshot()) => ({ type: 'OPEN_MAP', map, view: WHOLE_MAP }) as const
const onAir = apply(createEmptyShow(), { type: 'GO_LIVE', scene: scene() })

describe('a map on air', () => {
  it('opens over the scene and leaves it as it was', () => {
    const shown = apply(onAir, open())
    expect(shown).toMatchObject({ mode: 'scene', cue: onAir.cue, map: { mapId: 'terre' } })
    expect(apply(shown, { type: 'CLOSE_MAP' })).toEqual(onAir)
  })

  it('opens over black too, but not over a battle nor a rest', () => {
    expect(apply(createEmptyShow(), open()).map).not.toBeNull()
    const battle = apply(onAir, { type: 'ENTER_BATTLE' })
    expect(apply(battle, open())).toBe(battle)
    const fade = { assetId: 'x', volume: 50, durationSeconds: 9, inSeconds: 1, outSeconds: 1 }
    const rest = { startedAt: 0, endsAt: 9000, message: true, fade }
    const resting = apply(onAir, { type: 'START_REST', rest })
    expect(apply(resting, open())).toBe(resting)
  })

  it('closes when a scene or an encounter goes on air', () => {
    const shown = apply(onAir, open())
    expect(apply(shown, { type: 'GO_LIVE', scene: scene() }).map).toBeNull()
    expect(apply(shown, { type: 'ENTER_BATTLE' }).map).toBeNull()
  })

  it('follows its edits without moving, and ignores those of another map', () => {
    const view = { zoom: 2, x: 0.4, y: 0.6 }
    const shown = apply(onAir, open(), { type: 'SET_MAP_VIEW', view })
    const edited = apply(shown, { type: 'REFRESH_MAP', map: snapshot({ showLevels: true }) })
    expect(edited.map).toMatchObject({ view, run: 1, levels: { tintLowest: false } })
    const other = { ...snapshot(), mapId: 'altra' }
    expect(apply(shown, { type: 'REFRESH_MAP', map: other })).toBe(shown)
  })
})

describe('the sound of a map', () => {
  const music = (s: ShowState) => s.audio.music?.assetId ?? null
  const withMusic = snapshot({ audio: singleTrack('viaggio') })

  it('without any, the scene goes on; with no scene, silence', () => {
    expect(apply(onAir, open()).audio).toBe(onAir.audio)
    expect(music(apply(createEmptyShow(), open()))).toBeNull()
  })

  it('takes the place of the scene’s, which is back when the map closes', () => {
    const shown = apply(onAir, open(withMusic))
    expect(music(shown)).toBe('viaggio')
    const closed = apply(shown, { type: 'CLOSE_MAP' })
    expect(music(closed)).toBe('mare')
    // From the start: another run.
    expect(closed.audio.music!.run).toBeGreaterThan(shown.audio.music!.run)
  })

  it('an ambient sound alone is enough, music nobody starts is not', () => {
    expect(music(apply(onAir, open(snapshot({ audio: wind }))))).toBeNull()
    const listed = { ...singleTrack('viaggio'), defaultMusicId: null }
    expect(hasOwnSound(snapshot({ audio: listed }).audio)).toBe(false)
    expect(music(apply(onAir, open(snapshot({ audio: listed }))))).toBe('mare')
  })

  it('a track both have goes on without a break, in and out', () => {
    const same = apply(onAir, open(snapshot({ audio: singleTrack('mare') })))
    expect(same.audio.music!.run).toBe(onAir.audio.music!.run)
    expect(apply(same, { type: 'CLOSE_MAP' }).audio).toEqual(onAir.audio)
  })

  it('brings back what the GM had added to the scene', () => {
    const extra = { ...snapshot({ audio: wind }).audio.ambient[0]!, linkId: null }
    const added = apply(onAir, { type: 'ADD_AMBIENT', id: 'live', track: extra })
    const closed = apply(added, open(withMusic), { type: 'CLOSE_MAP' })
    expect(closed.audio.ambient).toEqual(added.audio.ambient)
  })

  it('from one map to another, the scene still waits under them', () => {
    const second = { ...snapshot(), mapId: 'altra' }
    const shown = apply(onAir, open(withMusic), open(second))
    expect(music(shown)).toBe('mare')
    expect(shown.map).toMatchObject({ mapId: 'altra', run: 2, under: null })
  })

  it('music of the map picked by hand lasts until it closes, whatever is edited meanwhile', () => {
    const listed = { ...singleTrack('viaggio'), defaultMusicId: null }
    const map = snapshot({ audio: listed })
    const picked = apply(onAir, open(map), { type: 'PLAY_MUSIC', track: map.audio.music[0]! })
    const edited = apply(picked, {
      type: 'REFRESH_MAP',
      map: snapshot({ audio: listed, showLevels: true }),
    })
    expect(music(edited)).toBe('viaggio')
    expect(music(apply(edited, { type: 'CLOSE_MAP' }))).toBe('mare')
  })

  it('a map that gets a sound while open is heard at once, and one that loses it is not', () => {
    const shown = apply(onAir, open(), { type: 'REFRESH_MAP', map: withMusic })
    expect(music(shown)).toBe('viaggio')
    expect(music(apply(shown, { type: 'REFRESH_MAP', map: snapshot() }))).toBe('mare')
  })

  it('an edit of the scene under it is heard once the map closes', () => {
    const shown = apply(onAir, open(withMusic), {
      type: 'REFRESH_LIVE',
      scene: scene(singleTrack('vento')),
    })
    expect(music(shown)).toBe('viaggio')
    expect(music(apply(shown, { type: 'CLOSE_MAP' }))).toBe('vento')
  })
})
