import { z } from 'zod'

import {
  MANUAL_EFFECT_FADE_SECONDS,
  SceneEffectsSchema,
  TransitionSchema,
  updateEffects,
  type SceneEffect,
  type Transition,
} from './ambience'
import type { AssetId } from './asset'
import {
  addAmbient,
  AudioPlanSchema,
  enterPlan,
  LiveAudioSchema,
  resolveAudio,
  restoreAudio,
  SILENCE,
  SILENT_PLAN,
  startMusic,
  updatePlan,
  type AmbientTrack,
  type AudioEnv,
  type AudioPlan,
  type Intro,
  type LiveAudio,
  type Pauses,
  type Track,
  type TrackSettings,
  type TrackSource,
} from './audio'
import {
  changeClock,
  closeClocks,
  LiveClocksSchema,
  NO_CLOCKS,
  nextNotice,
  openClocks,
  syncClocks,
  type LiveClock,
  type LiveClocks,
} from './clock'
import { PictureFadeSchema } from './fades'
import { HEADING_ID, LiveHeadingSchema, resolveHeading } from './heading'
import type { MapView } from './mapView'
import { isResting, LiveRestSchema, type LiveRest } from './rest'
import { SceneMediaSchema, type NarrativeScene } from './scene'
import { DEFAULT_SHOW_DEFAULTS, type ShowDefaults } from './showDefaults'
import { LiveStudySchema, studyEntries, type LiveStudy } from './study'
import { MAX_TEXT_LENGTH, TextOverlaySchema, TextStyleSchema } from './text'
import {
  endTelling,
  LiveTravelSchema,
  startTelling,
  todaysOutcome,
  type LiveTravel,
  type TravelOutcome,
} from './travel'
import { hasOwnSound, LiveMapSchema, type LiveMap, type MapSnapshot } from './worldMap'

/**
 * The narrative scene on the player screen, as a snapshot: every timing already resolved
 * against the defaults, so the Display needs neither the library nor the settings.
 */
export const LiveSceneSchema = z.object({
  sceneId: z.string().min(1),
  name: z.string(),
  media: SceneMediaSchema.nullable(),
  /** Title and subtitle; null = none. */
  heading: LiveHeadingSchema.nullable().default(null),
  texts: z.array(TextOverlaySchema),
  audio: AudioPlanSchema,
  effects: SceneEffectsSchema.default([]),
  fadeSeconds: PictureFadeSchema,
})
export type LiveScene = z.infer<typeof LiveSceneSchema>

/** A line the GM improvises at the table, outside any scene. */
export const QuickTextSchema = z.object({
  text: z.string().max(MAX_TEXT_LENGTH),
  style: TextStyleSchema,
  visible: z.boolean(),
})
export type QuickText = z.infer<typeof QuickTextSchema>

/** A black screen over everything; with audio, the music fades out too. */
export const BlackoutSchema = z.object({ on: z.boolean(), withAudio: z.boolean() })
export type Blackout = z.infer<typeof BlackoutSchema>

export const SHOW_MODES = ['scene', 'battle'] as const

/**
 * What is on air, decided by the Master. `mode` says whether the players see the narrative
 * scene or the battle; the narrative scene stays in `live` during a battle, so the screen
 * goes back to it when the battle ends. `cue` grows every time the picture changes: the
 * Display crossfades from one cue to the next.
 */
export const ShowStateSchema = z.object({
  mode: z.enum(SHOW_MODES),
  cue: z.int().min(0),
  /** How long the change to the current picture lasts: the fade of what came in. */
  fadeSeconds: PictureFadeSchema,
  live: LiveSceneSchema.nullable(),
  /** Which texts of the live scene are on screen, by text id; HEADING_ID for its heading. */
  textVisibility: z.record(z.string(), z.boolean()),
  quickText: QuickTextSchema.nullable(),
  blackout: BlackoutSchema,
  /** What the players are reading about an enemy, over the battle; null = no window. */
  study: LiveStudySchema.nullable().default(null),
  /** What the battle came in with instead of a crossfade; null otherwise. */
  transition: TransitionSchema.nullable().default(null),
  /** The effects over the picture now, and how long the last change to them takes. */
  effects: SceneEffectsSchema.default([]),
  effectsFadeSeconds: PictureFadeSchema.default(MANUAL_EFFECT_FADE_SECONDS),
  /** The music and the ambient sounds playing now. */
  audio: LiveAudioSchema,
  /** A map open over the scene, which waits under it with its texts and effects; null = none. */
  map: LiveMapSchema.nullable().default(null),
  /** The journey of the party, which waits while its map is not open; null = none. */
  travel: LiveTravelSchema.nullable().default(null),
  /** The party is resting, over everything else on air; null otherwise. */
  rest: LiveRestSchema.nullable().default(null),
  /** The clocks the players may see, and what of them is on screen. */
  clocks: LiveClocksSchema.default(NO_CLOCKS),
})
export type ShowState = z.infer<typeof ShowStateSchema>

/** Whether the players are seeing this scene: on air, with no map over it. */
export const isSceneShown = (show: ShowState, sceneId: string): boolean =>
  show.mode === 'scene' && show.map === null && show.live?.sceneId === sceneId

/** The journey the players are watching: its map is open. */
export const shownTravel = ({ travel, map }: ShowState): LiveTravel | null =>
  travel && map?.mapId === travel.mapId ? travel : null

export function createEmptyShow(): ShowState {
  return {
    mode: 'scene',
    cue: 0,
    fadeSeconds: DEFAULT_SHOW_DEFAULTS.fadeSeconds,
    live: null,
    textVisibility: {},
    quickText: null,
    blackout: { on: false, withAudio: false },
    study: null,
    transition: null,
    effects: [],
    effectsFadeSeconds: MANUAL_EFFECT_FADE_SECONDS,
    audio: SILENCE,
    map: null,
    travel: null,
    rest: null,
    clocks: NO_CLOCKS,
  }
}

/** The snapshot of a scene going live: its own timings, or the defaults where it has none. */
export function resolveLiveScene(
  scene: NarrativeScene,
  defaults: ShowDefaults,
  /** The library's tracks; a preview without sound needs none. */
  tracks: ReadonlyMap<AssetId, TrackSource> = new Map(),
): LiveScene {
  return {
    sceneId: scene.id,
    name: scene.name,
    media: scene.media,
    heading: resolveHeading(scene.heading, defaults.heading),
    texts: scene.texts,
    audio: resolveAudio(scene.audio, tracks, defaults.musicFadeSeconds),
    effects: scene.effects,
    fadeSeconds: scene.fadeSeconds ?? defaults.fadeSeconds,
  }
}

export type ShowCommand =
  /** Puts a scene on the player screen (leaving the battle, if one was shown). */
  | { type: 'GO_LIVE'; scene: LiveScene }
  /** The live scene was edited: the screen follows without a new transition. */
  | { type: 'REFRESH_LIVE'; scene: LiveScene }
  | { type: 'SET_TEXT_VISIBLE'; textId: string; visible: boolean }
  | { type: 'SET_QUICK_TEXT'; quickText: QuickText | null }
  | { type: 'SET_BLACKOUT'; on: boolean; withAudio?: boolean }
  /** Opens the study window (or changes what it shows), or closes it. Only over a battle. */
  | { type: 'SET_STUDY'; study: LiveStudy | null }
  /** Scrolls the study window: this entry goes to the top. */
  | { type: 'SET_STUDY_ENTRY'; entryId: string }
  /** The battle takes the screen; the narrative scene waits behind it. */
  | {
      type: 'ENTER_BATTLE'
      fadeSeconds?: number
      audio?: AudioPlan
      intro?: Intro | null
      effects?: SceneEffect[]
      transition?: Transition | null
    }
  /** The intro track is over: what comes after it goes on alone. */
  | { type: 'END_INTRO' }
  /** Back to the narrative scene that was on before the battle. */
  | { type: 'EXIT_BATTLE' }
  /** Opens a map over the scene, or over black. Not over a battle, nor while the screen rests. */
  | { type: 'OPEN_MAP'; map: MapSnapshot; view: MapView }
  /** The open map was edited, or the GM shows more or less of it. */
  | { type: 'REFRESH_MAP'; map: MapSnapshot }
  | { type: 'SET_MAP_VIEW'; view: MapView }
  | { type: 'CLOSE_MAP' }
  /** The journey starts, goes on or ends (null), and the map moves with the party. */
  | { type: 'SET_TRAVEL'; travel: LiveTravel | null; view?: MapView }
  /** The party has arrived: the music of what happens, or none. */
  | { type: 'TELL_TRAVEL'; outcome: TravelOutcome; track: Track | null }
  /** The party rests: what is on air waits under it, and comes back as it was. */
  | { type: 'START_REST'; rest: LiveRest }
  | { type: 'END_REST' }
  /** The clocks of the library that concern what is on air. */
  | { type: 'SYNC_CLOCKS'; clocks: LiveClock[] }
  /** The window of the clocks: all of them (null), or one with its description. */
  | { type: 'SHOW_CLOCKS'; clockId: string | null }
  | { type: 'HIDE_CLOCKS' }
  /** A clock gained or lost successes: the players see it move. */
  | { type: 'CLOCK_CHANGED'; clock: LiveClock; was: number }
  /** The notice on screen gives way to the next. */
  | { type: 'NEXT_CLOCK_NOTICE' }
  /** The effects to show now, of those of the scene: in its order, the last one in front. */
  | { type: 'SET_EFFECTS'; effects: SceneEffect[] }
  // Live sound: heard until the next change of scene, never written to the library.
  /** Replaces the music in progress; null stops it. */
  | { type: 'PLAY_MUSIC'; track: Track | null }
  | { type: 'SET_MUSIC'; changes: Partial<TrackSettings> }
  | { type: 'ADD_AMBIENT'; id: string; track: AmbientTrack }
  | { type: 'SET_AMBIENT'; id: string; changes: Partial<TrackSettings & { pauses: Pauses | null }> }
  | { type: 'STOP_AMBIENT'; id: string }

const REAL_ENV: AudioEnv = { random: () => Math.random(), now: () => Date.now() }

/** What appears on its own when a scene goes live (the heading after its delay). */
function initialVisibility(scene: LiveScene): Record<string, boolean> {
  return {
    ...Object.fromEntries(scene.texts.map((t) => [t.id, t.autoShow])),
    ...(scene.heading && { [HEADING_ID]: scene.heading.stay !== 'manual' }),
  }
}

/**
 * The sound with this map open. Its own takes the place of the scene's, which waits in `under`;
 * a map without sound leaves the scene's playing.
 */
function withMap(
  { audio, cue, map: open }: ShowState,
  map: Omit<LiveMap, 'under'>,
  env: AudioEnv,
): Pick<ShowState, 'audio' | 'map'> {
  const under = open?.under ?? null
  if (!hasOwnSound(map.audio)) {
    return { audio: under ? restoreAudio(audio, under, env) : audio, map: { ...map, under: null } }
  }
  const own = enterPlan(audio, map.audio, `map:${cue}`, env)
  return { audio: own, map: { ...map, under: under ?? audio } }
}

/** The music of an outcome is over: what it had covered is heard again. */
function afterTelling(state: ShowState, env: AudioEnv): ShowState {
  if (!state.travel?.telling) return state
  return { ...state, ...endTelling({ audio: state.audio, travel: state.travel }, env) }
}

/** Another sound has taken over, and nothing is left to give back. */
const quiet = (travel: LiveTravel | null) => travel && { ...travel, telling: null }

/**
 * Applies a command of the GM to what is on air. Pure; returns the same object when the
 * command changes nothing, so no-op commands are not sent to the Display.
 */
export function applyShowCommand(
  state: ShowState,
  command: ShowCommand,
  env: AudioEnv = REAL_ENV,
): ShowState {
  const clocks = (next: LiveClocks) => (next === state.clocks ? state : { ...state, clocks: next })
  const sounding = (audio: LiveAudio) => (audio === state.audio ? state : { ...state, audio })
  switch (command.type) {
    case 'GO_LIVE':
      return {
        ...state,
        mode: 'scene',
        cue: state.cue + 1,
        fadeSeconds: command.scene.fadeSeconds,
        live: command.scene,
        textVisibility: initialVisibility(command.scene),
        // An improvised line belongs to the moment: it does not follow into the next scene.
        quickText: state.quickText && { ...state.quickText, visible: false },
        audio: enterPlan(state.audio, command.scene.audio, `${state.cue + 1}`, env),
        study: null,
        transition: null,
        effects: command.scene.effects,
        effectsFadeSeconds: command.scene.fadeSeconds,
        map: null,
        travel: quiet(state.travel),
        rest: null,
        clocks: closeClocks(state.clocks),
      }

    case 'REFRESH_LIVE': {
      if (state.live?.sceneId !== command.scene.sceneId) return state
      // Texts already on screen keep their state; texts added meanwhile wait for the GM.
      const { heading, texts } = command.scene
      const textVisibility = {
        ...Object.fromEntries(texts.map((t) => [t.id, state.textVisibility[t.id] ?? false])),
        ...(heading && {
          // Written while on air: it shows, as it would have on entering the scene.
          [HEADING_ID]: state.textVisibility[HEADING_ID] ?? heading.stay !== 'manual',
        }),
      }
      const before = state.live.audio
      const updated = (audio: LiveAudio) =>
        updatePlan(audio, before, command.scene.audio, `${state.cue}`, env)
      // Covered by the sound of a map, the scene's changes are heard once it closes.
      const under = state.map?.under
      const audio = state.mode === 'scene' && !under ? updated(state.audio) : state.audio
      const map = state.map && under ? { ...state.map, under: updated(under) } : state.map
      const effects =
        state.mode === 'scene'
          ? updateEffects(state.effects, state.live.effects, command.scene.effects)
          : state.effects
      return {
        ...state,
        live: command.scene,
        textVisibility,
        audio,
        map,
        effects,
        effectsFadeSeconds: MANUAL_EFFECT_FADE_SECONDS,
      }
    }

    case 'SET_TEXT_VISIBLE': {
      const known =
        command.textId === HEADING_ID
          ? state.live?.heading != null
          : (state.live?.texts.some((t) => t.id === command.textId) ?? false)
      if (!known || (state.textVisibility[command.textId] ?? false) === command.visible) {
        return state
      }
      return {
        ...state,
        textVisibility: { ...state.textVisibility, [command.textId]: command.visible },
      }
    }

    case 'SET_QUICK_TEXT':
      return { ...state, quickText: command.quickText }

    case 'SET_BLACKOUT': {
      const withAudio = command.withAudio ?? state.blackout.withAudio
      if (state.blackout.on === command.on && state.blackout.withAudio === withAudio) return state
      return { ...state, blackout: { on: command.on, withAudio } }
    }

    case 'SET_STUDY': {
      const { study } = command
      if (study === null) return state.study ? { ...state, study: null } : state
      if (state.mode !== 'battle') return state
      // Another level of the same enemy: the entry on top stays there, if it is still shown.
      const top = state.study?.combatantId === study.combatantId ? state.study.entryId : null
      const entryId = studyEntries(study).find((e) => e.id === top)?.id ?? study.entryId
      // One window at a time in the middle of the screen.
      return { ...state, study: { ...study, entryId }, clocks: closeClocks(state.clocks) }
    }

    case 'SET_STUDY_ENTRY': {
      const { study } = state
      const { entryId } = command
      if (!study || study.entryId === entryId) return state
      if (!studyEntries(study).some((e) => e.id === entryId)) return state
      return { ...state, study: { ...study, entryId } }
    }

    // From a battle too: an ended one gives way to the next.
    case 'ENTER_BATTLE': {
      const fadeSeconds = command.fadeSeconds ?? DEFAULT_SHOW_DEFAULTS.fadeSeconds
      return {
        ...state,
        mode: 'battle',
        cue: state.cue + 1,
        fadeSeconds,
        transition: command.transition ?? null,
        effects: command.effects ?? [],
        effectsFadeSeconds: fadeSeconds,
        audio: enterPlan(state.audio, command.audio ?? SILENT_PLAN, `${state.cue + 1}`, env, {
          intro: command.intro,
        }),
        map: null,
        travel: quiet(state.travel),
        rest: null,
        clocks: closeClocks(state.clocks),
      }
    }

    case 'EXIT_BATTLE':
      if (state.mode === 'scene') return state
      return {
        ...state,
        mode: 'scene',
        cue: state.cue + 1,
        // Leaving with no scene behind: to black, with the fade the battle came in with.
        fadeSeconds: state.live?.fadeSeconds ?? state.fadeSeconds,
        study: null,
        clocks: closeClocks(state.clocks),
        transition: null,
        effects: state.live?.effects ?? [],
        effectsFadeSeconds: state.live?.fadeSeconds ?? state.fadeSeconds,
        // Coming back is entering the scene again.
        textVisibility: state.live ? initialVisibility(state.live) : {},
        audio: enterPlan(state.audio, state.live?.audio ?? SILENT_PLAN, `${state.cue + 1}`, env, {
          restartMusic: true,
        }),
      }

    case 'OPEN_MAP': {
      if (state.mode === 'battle' || isResting(state)) return state
      const before = afterTelling(state, env)
      const run = (state.map?.run ?? 0) + 1
      return { ...before, ...withMap(before, { ...command.map, view: command.view, run }, env) }
    }

    case 'REFRESH_MAP': {
      const { map } = state
      if (map?.mapId !== command.map.mapId) return state
      const { audio: before } = map
      const { audio: after } = command.map
      // Who is heard does not change: only what was edited does.
      if (hasOwnSound(before) === hasOwnSound(after)) {
        const audio = map.under
          ? updatePlan(state.audio, before, after, `map:${state.cue}`, env)
          : state.audio
        return { ...state, audio, map: { ...map, ...command.map } }
      }
      const settled = afterTelling(state, env)
      return { ...settled, ...withMap(settled, { ...map, ...command.map }, env) }
    }

    case 'SET_MAP_VIEW':
      if (!state.map) return state
      return { ...state, map: { ...state.map, view: command.view } }

    case 'CLOSE_MAP': {
      if (!state.map) return state
      const { under } = state.map
      if (!under) return { ...afterTelling(state, env), map: null }
      const audio = restoreAudio(state.audio, under, env)
      return { ...state, map: null, travel: quiet(state.travel), audio }
    }

    case 'SET_TRAVEL': {
      const { travel, view } = command
      // The music of an outcome lasts as long as it is told.
      const before = travel?.phase === 'outcome' ? state : afterTelling(state, env)
      return {
        ...before,
        travel: travel && { ...travel, telling: before.travel?.telling ?? null },
        map: before.map && view ? { ...before.map, view } : before.map,
      }
    }

    case 'TELL_TRAVEL': {
      const travel = shownTravel(state)
      if (!travel || todaysOutcome(travel) !== command.outcome) return state
      if (!command.track && !travel.telling) return state
      const { outcome, track } = command
      return { ...state, ...startTelling({ audio: state.audio, travel }, outcome, track, env) }
    }

    case 'START_REST':
      return { ...state, rest: command.rest }

    case 'END_REST':
      return state.rest ? { ...state, rest: null } : state

    case 'SYNC_CLOCKS':
      return clocks(syncClocks(state.clocks, command.clocks))

    case 'SHOW_CLOCKS': {
      const next = openClocks(state.clocks, command.clockId)
      return next === state.clocks ? state : { ...state, clocks: next, study: null }
    }

    case 'HIDE_CLOCKS':
      return clocks(closeClocks(state.clocks))

    case 'CLOCK_CHANGED':
      return clocks(changeClock(state.clocks, command.clock, command.was))

    case 'NEXT_CLOCK_NOTICE':
      return clocks(nextNotice(state.clocks))

    case 'SET_EFFECTS':
      return {
        ...state,
        effects: command.effects,
        effectsFadeSeconds: MANUAL_EFFECT_FADE_SECONDS,
      }

    case 'END_INTRO':
      return state.audio.intro ? sounding({ ...state.audio, intro: null }) : state

    case 'PLAY_MUSIC': {
      const next = sounding(startMusic(state.audio, command.track, false, env))
      const { map } = state
      // Music of the map, picked from the mixer: it is over when the map closes.
      const ofMap = map?.audio.music.some((m) => m.linkId === command.track?.linkId) ?? false
      return map && ofMap && !map.under ? { ...next, map: { ...map, under: state.audio } } : next
    }

    case 'SET_MUSIC':
      if (!state.audio.music) return state
      return sounding({ ...state.audio, music: { ...state.audio.music, ...command.changes } })

    case 'ADD_AMBIENT':
      return sounding(addAmbient(state.audio, command.id, command.track, env))

    case 'SET_AMBIENT':
      return sounding({
        ...state.audio,
        ambient: state.audio.ambient.map((a) =>
          a.id === command.id ? { ...a, ...command.changes } : a,
        ),
      })

    case 'STOP_AMBIENT':
      return sounding({
        ...state.audio,
        ambient: state.audio.ambient.filter((a) => a.id !== command.id),
      })
  }
}
