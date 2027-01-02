import { Music, Radio } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { useAssetMeta } from '@/app/library/assetHooks'
import { useShowDefaults, useWorldParty, useUnits } from '@/app/library/hooks'
import { useShowStore } from '@/app/store'
import {
  DEFAULT_SHOW_DEFAULTS,
  isResting,
  isSceneShown,
  resolveLiveScene,
  resolveMap,
  shownTravel,
  WHOLE_MAP,
  type Encounter,
  type NarrativeScene as NarrativeSceneData,
  type Scene,
  type Unit,
  type UnitId,
  type WorldMap,
} from '@/domain'
import {
  BattleScene as BattleStage,
  NarrativeScene,
  AmbienceLayer,
  HeadingText,
  MapScreen,
  OverlayText,
  SceneEditingContext,
  ScaledStage,
} from '@/features/display'
import { Button } from '@/shared/ui/Button'

import { SendMapButton } from '../maps/SendMapButton'
import { previewBattle } from '../scenes/layout/previewBattle'
import { BattleInProgressNote, SendEncounterButton } from '../scenes/SendEncounterButton'
import { PlayerLayers } from './MapCommands'
import { sendMap, useMapStage } from './mapStage'
import { sendScene } from './sendScene'

const PREVIEW_TIMING = { seconds: 0.3, delay: 0 }

const KBD =
  'rounded bg-command-deep/60 px-1.5 py-0.5 font-sans text-xs font-semibold text-command-deep-ink shadow-[inset_0_-1px_0_rgba(255,255,255,0.15)]'

/** The key that does the same as the primary command. */
function EnterKey() {
  const { t } = useTranslation()
  return (
    <kbd className={`ml-1 ${KBD}`} aria-hidden="true">
      {t('stage.keys.enter')}
    </kbd>
  )
}

/** The selected narrative scene as the players would see it, timings resolved. */
function NarrativePreview({ scene }: { scene: NarrativeSceneData }) {
  const { t } = useTranslation()
  const defaults = useShowDefaults() ?? DEFAULT_SHOW_DEFAULTS
  const snapshot = useMemo(() => resolveLiveScene(scene, defaults), [scene, defaults])
  const onAir = useShowStore((s) => isSceneShown(s.show, scene.id))
  const resting = useShowStore((s) => isResting(s.show))
  const free = !onAir && !resting

  return (
    <>
      <div aria-hidden="true" className="pointer-events-none rounded-lg ring-2 ring-accent/70">
        <ScaledStage>
          <NarrativeScene scene={snapshot} />
          <AmbienceLayer key={scene.id} effects={scene.effects} timing={PREVIEW_TIMING} />
          {snapshot.heading && snapshot.heading.stay !== 'manual' && (
            <HeadingText heading={snapshot.heading} />
          )}
          {/* The texts that appear with the scene, as the players will first see them. */}
          {snapshot.texts
            .filter((text) => text.autoShow)
            .map((text) => (
              <OverlayText
                key={text.id}
                text={text.text}
                textStyle={text.style}
                position={text.position}
                anchor={text.anchor}
              />
            ))}
        </ScaledStage>
      </div>
      <SceneFacts scene={scene}>
        {snapshot.fadeSeconds === 0
          ? t('stage.preview.cut')
          : t('stage.preview.transition', { seconds: snapshot.fadeSeconds })}
      </SceneFacts>
      <Button
        variant="primary"
        className="h-12 w-full text-base"
        disabled={!free}
        onClick={() => sendScene(scene)}
      >
        <Radio className="h-5 w-5" aria-hidden="true" />
        {t(
          onAir
            ? 'stage.preview.alreadyOnAir'
            : resting
              ? 'stage.preview.resting'
              : 'stage.preview.goLive',
        )}
        {free && <EnterKey />}
      </Button>
    </>
  )
}

/** An encounter: its field once the fighters are in, with who takes it by default. */
function BattlePreview({ scene }: { scene: Encounter }) {
  const { t } = useTranslation()
  const party = useUnits('party')
  const bestiary = useUnits('enemy')
  const units = useMemo(
    () => new Map<UnitId, Unit>([...(party ?? []), ...(bestiary ?? [])].map((u) => [u.id, u])),
    [party, bestiary],
  )
  const battle = useMemo(() => {
    const fielded = (party ?? []).filter((u) => u.fielded).map((u) => u.id)
    return previewBattle(scene, units, fielded)
  }, [scene, units, party])
  const enemies = scene.enemies.reduce((sum, e) => sum + e.count, 0)

  return (
    <>
      <div aria-hidden="true" className="pointer-events-none rounded-lg ring-2 ring-accent/70">
        <ScaledStage>
          <SceneEditingContext.Provider value={true}>
            <BattleStage battle={battle} />
          </SceneEditingContext.Provider>
          <AmbienceLayer key={scene.id} effects={scene.effects} timing={PREVIEW_TIMING} />
        </ScaledStage>
      </div>
      <SceneFacts scene={scene}>{t('scenes.enemyCount', { count: enemies })}</SceneFacts>
      <SendEncounterButton scene={scene} className="h-12 w-full text-base" iconClassName="h-5 w-5">
        <EnterKey />
      </SendEncounterButton>
      <BattleInProgressNote besides={scene.id} />
    </>
  )
}

/** A map as the players would see it, and what they see over its picture. */
function MapPreview({ map }: { map: WorldMap }) {
  const { t } = useTranslation()
  const defaults = useShowDefaults() ?? DEFAULT_SHOW_DEFAULTS
  const party = useWorldParty()
  const snapshot = useMemo(
    () => resolveMap(map, defaults, undefined, party),
    [map, defaults, party],
  )
  const gmView = useMapStage((s) => (s.follow ? s.view : null))
  const travel = useShowStore((s) => shownTravel(s.show))
  const openView = useShowStore((s) => (s.show.map?.mapId === map.id ? s.show.map.view : null))

  return (
    <>
      <div aria-hidden="true" className="pointer-events-none rounded-lg ring-2 ring-accent/70">
        <ScaledStage>
          {snapshot && (
            <MapScreen
              map={snapshot}
              view={gmView ?? openView ?? WHOLE_MAP}
              travel={travel?.mapId === map.id ? travel : null}
            />
          )}
        </ScaledStage>
      </div>
      <SceneFacts scene={map}>{t('maps.regia.kind')}</SceneFacts>
      {map.picture && <PlayerLayers map={map} />}
      <SendMapButton
        map={map}
        onSend={() => sendMap(map.id)}
        className="h-12 w-full text-base"
        iconClassName="h-5 w-5"
      >
        <EnterKey />
      </SendMapButton>
    </>
  )
}

/** Name, one fact (timing or line-up) and the sound. */
function SceneFacts({ scene, children }: { scene: Scene | WorldMap; children: string }) {
  const { t } = useTranslation()
  const { music, defaultMusicId, ambient } = scene.audio
  const track = useAssetMeta(music.find((m) => m.id === defaultMusicId)?.assetId ?? null)?.name
  const videoSound =
    'kind' in scene && scene.kind === 'narrative' && (scene.media?.videoAudio ?? false)
  const sound = [
    track,
    ambient.length > 0 ? t('stage.onAir.ambient', { count: ambient.length }) : null,
    videoSound ? t('stage.onAir.videoSound') : null,
  ].filter(Boolean)
  return (
    <div className="flex min-w-0 flex-col">
      <h3 className="truncate font-display text-lg font-semibold tracking-wide text-ink-bright">
        {scene.name}
      </h3>
      <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted">
        <span className="shrink-0 tabular-nums">{children}</span>
        <span aria-hidden="true">·</span>
        <Music className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="sr-only">{t('stage.onAir.music')}:</span>
        <span className={`truncate ${sound.length > 0 ? 'text-ink-soft' : ''}`}>
          {sound.length > 0 ? sound.join(' · ') : t('stage.onAir.noMusic')}
        </span>
      </p>
    </div>
  )
}

/**
 * The selected scene, encounter or map before it goes on air. "Manda in onda" is the page's one
 * primary command.
 */
export function PreviewPanel({ scene, map }: { scene: Scene | null; map: WorldMap | null }) {
  const { t } = useTranslation()
  return (
    <section aria-labelledby="regia-preview" className="flex flex-col gap-3 short:gap-2">
      <h2 id="regia-preview" className="text-xs font-semibold tracking-wider text-muted uppercase">
        {t('stage.preview.title')}
      </h2>
      {map ? (
        <MapPreview map={map} />
      ) : scene === null ? (
        <>
          <div className="flex aspect-video items-center justify-center rounded-lg bg-panel/60 px-8 text-center text-sm text-muted ring-1 ring-line">
            {t('stage.preview.empty')}
          </div>
          {/* The primary command keeps its place, waiting for a scene. */}
          <Button variant="primary" className="h-12 w-full text-base" disabled>
            <Radio className="h-5 w-5" aria-hidden="true" />
            {t('stage.preview.goLive')}
          </Button>
        </>
      ) : scene.kind === 'narrative' ? (
        <NarrativePreview scene={scene} />
      ) : (
        <BattlePreview scene={scene} />
      )}
    </section>
  )
}
