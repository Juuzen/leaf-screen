import { rectSortingStrategy } from '@dnd-kit/sortable'
import { Map as MapIcon, Plus, Swords } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'

import { useAreas, useAreaScenes, useMaps, useScene, useSceneCounts } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { useOnAirId } from '@/app/show/onAir'
import { readLastArea } from '@/app/show/session'
import { showStore, useShowStore } from '@/app/store'
import { createEncounter, createNarrativeScene, type Area, type Scene } from '@/domain'
import { Button } from '@/shared/ui/Button'

import { useSendEncounter } from '../scenes/useSendEncounter'
import { scenePath, sectionPath } from '../shell/sections'
import { AreaColumn } from './AreaColumn'
import { GameCommands } from './GameCommands'
import { toggleAllTexts, toggleHeading, toggleTextAt } from './liveTexts'
import { MapColumn } from './MapColumn'
import { MapPanel } from './MapPanel'
import { sendMap } from './mapStage'
import { OnAirPanel } from './OnAirPanel'
import { PreviewPanel } from './PreviewPanel'
import { defaultSelection, NO_AREA, stepInGrid, type GridStep } from './regiaModel'
import { useRegia } from './regiaStore'
import { SceneCard } from './SceneCard'
import { sendScene } from './sendScene'
import { SortableList } from './SortableList'

const ARROWS: Record<string, GridStep> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
}

/** Where typing, a menu or a dialog owns the keys. */
const OWNS_KEYS =
  'input, textarea, select, dialog, [contenteditable="true"], [role="menu"], [role="dialog"]'

const focusCard = (id: string) =>
  document.querySelector<HTMLElement>(`[data-scene-card="${id}"]`)?.focus()

/** Enter or double click: a scene or an encounter goes on air, as from its preview. */
function useGoLive() {
  const sendEncounter = useSendEncounter()
  return (scene: Scene) => {
    if (scene.kind === 'battle') void sendEncounter(scene)
    else sendScene(scene)
  }
}

/**
 * Arrows walk the scenes of the open area (up and down by rows), Enter sends the selected one
 * on air, B covers the screen, T and 1–9 show and hide the live scene's
 * texts, A adds to what is on air. Off while typing; a card's own Enter wins.
 */
function useRegiaShortcuts(
  scenes: Scene[],
  selectedId: string | null,
  /** What Enter does, with something selected. */
  send: (() => void) | null,
  gridRef: RefObject<HTMLUListElement | null>,
  addRef: RefObject<HTMLDivElement | null>,
) {
  const select = useRegia((s) => s.select)
  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
    const target = e.target instanceof HTMLElement ? e.target : null
    if (target?.closest(OWNS_KEYS)) return

    const step = ARROWS[e.key]
    if (step) {
      const grid = gridRef.current
      const columns = grid
        ? getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1
        : 1
      const current = scenes.findIndex((s) => s.id === selectedId)
      const next = stepInGrid(current, step, scenes.length, columns)
      const scene = next === null ? undefined : scenes[next]
      if (!scene) return
      e.preventDefault()
      select(scene.id)
      focusCard(scene.id)
    } else if (e.key === 'Enter' && (target === null || target === document.body) && send) {
      e.preventDefault()
      send()
    } else if (e.key.toLowerCase() === 'b' && !e.shiftKey && !e.repeat) {
      e.preventDefault()
      const { show, dispatch } = showStore.getState()
      dispatch({ type: 'SET_BLACKOUT', on: !show.blackout.on })
    } else if (e.key.toLowerCase() === 'a' && !e.shiftKey && !e.repeat) {
      e.preventDefault()
      addRef.current?.querySelector('button')?.click()
    } else if (e.key.toLowerCase() === 't' && !e.shiftKey && !e.repeat) {
      e.preventDefault()
      const { show, dispatch } = showStore.getState()
      toggleAllTexts(show).forEach((c) => dispatch(c))
    } else if (/^[0-9]$/.test(e.key) && !e.repeat) {
      const { show, dispatch } = showStore.getState()
      const command = e.key === '0' ? toggleHeading(show) : toggleTextAt(show, Number(e.key) - 1)
      if (!command) return
      e.preventDefault()
      dispatch(command)
    }
  })

  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKeyDown(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}

/** What is open: an area, or the scenes in none. */
type OpenArea = { id: string; name: string }

/** The open area: its scenes and encounters as cards, and the way to add one. */
function SceneColumn({
  area,
  areas,
  scenes,
  selectedId,
  liveId,
  gridRef,
}: {
  area: OpenArea
  areas: Area[]
  scenes: Scene[]
  selectedId: string | null
  liveId: string | null
  gridRef: RefObject<HTMLUListElement | null>
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const select = useRegia((s) => s.select)
  const act = useGoLive()
  const [busy, setBusy] = useState(false)
  // Encounters in no area live in their own section, not here.
  const loose = area.id === NO_AREA

  const create = async (kind: 'narrative' | 'battle') => {
    setBusy(true)
    const id = crypto.randomUUID()
    const scene =
      kind === 'narrative'
        ? createNarrativeScene(id, t('stage.scenes.newNarrative'))
        : createEncounter(id, t('stage.scenes.newBattle'))
    await library.addScene(scene, loose ? null : area.id)
    select(id)
    void navigate(`${scenePath(id)}?new=1`)
  }

  return (
    <section aria-labelledby="regia-area" className="flex min-h-0 min-w-0 flex-col gap-4">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2
          id="regia-area"
          className="min-w-0 truncate font-display text-2xl font-bold tracking-wide text-ink-strong"
        >
          {area.name}
        </h2>
        <span className="shrink-0 text-sm text-muted tabular-nums">
          {t('stage.areas.count', { count: scenes.length })}
        </span>
        <div className="ml-auto flex shrink-0 gap-1.5">
          <Button
            size="sm"
            disabled={busy}
            aria-label={t('stage.scenes.addNarrative')}
            title={t('stage.scenes.addNarrative')}
            onClick={() => void create('narrative')}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('stage.scenes.addNarrativeShort')}
          </Button>
          {!loose && (
            <Button
              size="sm"
              disabled={busy}
              aria-label={t('stage.scenes.addBattle')}
              title={t('stage.scenes.addBattle')}
              onClick={() => void create('battle')}
            >
              <Swords className="h-4 w-4" aria-hidden="true" />
              {t('stage.scenes.addBattleShort')}
            </Button>
          )}
        </div>
      </header>

      {scenes.length === 0 ? (
        <p className="max-w-prose rounded-lg border border-dashed border-edge px-5 py-8 text-sm text-soft">
          {t('stage.scenes.empty')}
        </p>
      ) : (
        <SortableList
          ids={scenes.map((s) => s.id)}
          strategy={rectSortingStrategy}
          onMove={(id, index) => void library.moveScene(id, loose ? null : area.id, index)}
        >
          <ul
            ref={gridRef}
            aria-label={t('stage.scenes.label', { area: area.name })}
            className="-m-1.5 grid min-h-0 grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] content-start gap-2 overflow-y-auto p-1.5"
          >
            {scenes.map((scene) => (
              <SceneCard
                key={scene.id}
                scene={scene}
                areas={areas}
                selected={scene.id === selectedId}
                onAir={scene.id === liveId}
                onSelect={() => select(scene.id)}
                onGoLive={() => act(scene)}
              />
            ))}
          </ul>
        </SortableList>
      )}
    </section>
  )
}

/** First visit: a campaign needs a place before it has scenes. */
function NoAreas() {
  const { t } = useTranslation()
  const openArea = useRegia((s) => s.openArea)
  return (
    <div className="flex max-w-prose flex-col items-start gap-4 rounded-lg border border-dashed border-edge px-6 py-8">
      <MapIcon className="h-6 w-6 text-accent-ink" aria-hidden="true" />
      <p className="text-base text-ink-soft">{t('stage.areas.empty')}</p>
      <Button
        variant="primary"
        onClick={() =>
          void library.createArea(t('stage.areas.firstName')).then((a) => openArea(a.id))
        }
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('stage.areas.createFirst')}
      </Button>
      <Link
        to={sectionPath('settings')}
        className="text-sm text-accent-ink underline-offset-2 hover:underline"
      >
        {t('stage.areas.importInstead')}
      </Link>
    </div>
  )
}

/**
 * The Regia, home of the Master: areas and maps on the left, the open area's scenes or the
 * selected map in the middle,
 * and on the right the selected scene before it goes on air and what the players see now.
 */
export function RegiaPage() {
  const { t } = useTranslation()
  const areas = useAreas()
  const counts = useSceneCounts() ?? {}
  const liveId = useOnAirId()
  const liveAreaId = useScene(liveId)?.areaId ?? null
  const maps = useMaps()
  const mapOpen = useShowStore((s) => s.show.map !== null)
  const { areaId, sceneId, mapId, openArea } = useRegia()
  const act = useGoLive()
  const gridRef = useRef<HTMLUListElement>(null)
  const addRef = useRef<HTMLDivElement>(null)
  const loose = useAreaScenes(null)
  const [lastArea] = useState(readLastArea)

  // What the GM opened, else the area on air, else the last one that was (before the app was
  // closed), else the first; the loose scenes when that is all.
  const looseArea = loose?.length ? { id: NO_AREA, name: t('stage.areas.none') } : null
  const areaOf = (id: string | null): OpenArea | null =>
    id === NO_AREA ? looseArea : (areas?.find((a) => a.id === id) ?? null)
  const area: OpenArea | null =
    areaOf(areaId) ??
    areaOf(liveAreaId) ??
    areaOf(lastArea && (lastArea.areaId ?? NO_AREA)) ??
    areas?.[0] ??
    looseArea
  const scenes = useAreaScenes(area && area.id !== NO_AREA ? area.id : null)
  const selected = scenes?.find((s) => s.id === sceneId) ?? defaultSelection(scenes ?? [], liveId)

  /** In place of the area and its scenes, until one of them is opened. */
  const map = maps?.find((m) => m.id === mapId) ?? null
  const send = map ? () => sendMap(map.id) : selected && (() => act(selected))

  useRegiaShortcuts(map ? [] : (scenes ?? []), selected?.id ?? null, send, gridRef, addRef)

  if (areas === undefined || loose === undefined || maps === undefined) return null

  return (
    <div className="flex flex-col gap-4 @5xl:h-[calc(100dvh-7rem)]">
      <h1 className="sr-only">{t('master.nav.stage')}</h1>
      {areas.length === 0 && loose.length === 0 && maps.length === 0 ? (
        <NoAreas />
      ) : (
        <div className="grid min-h-0 flex-1 gap-6 @5xl:grid-cols-[13.5rem_minmax(0,1fr)_21rem] @7xl:grid-cols-[15rem_minmax(0,1fr)_25rem]">
          {/* A long list of areas scrolls; the commands under it stay in sight. */}
          <div className="flex min-h-0 flex-col gap-5">
            <AreaColumn
              areas={areas}
              counts={counts}
              looseCount={loose.length}
              openAreaId={map ? null : (area?.id ?? null)}
              // Under a map the scene is not what the players see.
              liveAreaId={mapOpen ? null : liveAreaId}
              onOpen={openArea}
            />
            <MapColumn maps={maps} selectedId={map?.id ?? null} />
            <GameCommands />
          </div>

          {map ? (
            <MapPanel key={map.id} map={map} />
          ) : area === null ? (
            <NoAreas />
          ) : (
            scenes && (
              <SceneColumn
                area={area}
                areas={areas}
                scenes={scenes}
                selectedId={selected?.id ?? null}
                liveId={mapOpen ? null : liveId}
                gridRef={gridRef}
              />
            )
          )}

          {/* The padding keeps the monitor's ring inside: a scrolling column clips its sides. */}
          <div className="-mx-2 flex min-h-0 flex-col gap-5 overflow-y-auto px-2 pb-1 short:gap-2.5">
            <PreviewPanel scene={selected} map={map} />
            <OnAirPanel addRef={addRef} />
          </div>
        </div>
      )}
    </div>
  )
}
