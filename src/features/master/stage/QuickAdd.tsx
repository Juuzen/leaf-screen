import { AudioLines, CloudRain, Music, Pin, Plus, X, type LucideIcon } from 'lucide-react'
import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'

import { useAssets } from '@/app/library/assetHooks'
import { useShowDefaults } from '@/app/library/hooks'
import { keepInScene, type LiveAddition } from '@/app/show/keepInScene'
import { showStore, useBattleStore, useShowStore } from '@/app/store'
import {
  ambientAssetRef,
  DEFAULT_SHOW_DEFAULTS,
  MAX_AMBIENT,
  resolveTrack,
  setLiveEffect,
  type AmbientRef,
  type AssetId,
  type AssetMeta,
} from '@/domain'
import { Button } from '@/shared/ui/Button'
import { Popover } from '@/shared/ui/Popover'

import { LibraryChooser } from '../assets/AssetPicker'
import { useAudioPreview } from '../assets/audioPreview'
import { UploadButton } from '../assets/UploadButton'
import { useAmbientEffects } from '../effects/ambientEffects'
import { EffectChip } from '../effects/EffectChip'
import { EditorTabs } from '../scenes/EditorTabs'
import { useChosenAudio, useChosenEffects } from './onAirContent'
import { KBD, QUICK_COMMAND, WINDOW_OFF } from './windowButton'

const TITLE = 'text-xs font-medium tracking-wide text-muted uppercase'

/** Puts things on air and takes them off, whether what is on air has them or not. */
function useOnAir() {
  const chosenAudio = useChosenAudio()
  const chosenEffects = useChosenEffects()
  const { musicFadeSeconds } = useShowDefaults() ?? DEFAULT_SHOW_DEFAULTS
  const { dispatch } = showStore.getState()
  const now = () => showStore.getState().show

  return {
    /** A track the scene has plays as the scene says; any other, as the library says. */
    music(asset: AssetMeta, on: boolean) {
      if (on) useAudioPreview.getState().stop()
      const own = chosenAudio?.music.find((m) => m.assetId === asset.id)
      const track = own ?? resolveTrack(asset.id, asset, musicFadeSeconds)
      dispatch({ type: 'PLAY_MUSIC', track: on ? track : null })
    },
    /** Off, every copy of the sound stops. */
    ambient(asset: AssetMeta, on: boolean) {
      if (on) {
        useAudioPreview.getState().stop()
        const own = chosenAudio?.ambient.find((a) => a.assetId === asset.id)
        const track = own ?? { ...resolveTrack(asset.id, asset, musicFadeSeconds), pauses: null }
        dispatch({ type: 'ADD_AMBIENT', id: crypto.randomUUID(), track })
      } else {
        for (const a of now().audio.ambient) {
          if (a.assetId === asset.id) dispatch({ type: 'STOP_AMBIENT', id: a.id })
        }
      }
    },
    effect(ref: AmbientRef, on: boolean) {
      const opacity = chosenEffects.find((e) => e.effect === ref)?.opacity ?? 100
      const effects = setLiveEffect(chosenEffects, now().effects, ref, on ? opacity : null)
      dispatch({ type: 'SET_EFFECTS', effects })
    },
  }
}

type Added = { key: string; icon: LucideIcon; name: string; what: LiveAddition; off: () => void }

/** What is on air now and is not of the scene, or of the encounter. */
function useAdditions(): Added[] {
  const { t } = useTranslation()
  const { audio, effects, map } = useShowStore((s) => s.show)
  const dispatch = useShowStore((s) => s.dispatch)
  const chosen = useChosenEffects()
  const onAir = useOnAir()
  const { nameOf } = useAmbientEffects()
  const tracks = useAssets('music')
  const trackName = (id: AssetId) => tracks?.find((a) => a.id === id)?.name ?? t('assets.missing')
  const inBattle = useShowStore((s) => s.show.mode === 'battle')
  // Once the battle is over, its music is that of the outcome: nobody added it.
  const outcome = useBattleStore((s) => s.battle.phase === 'ended') && inBattle
  const music = outcome || audio.music?.linkId !== null ? null : audio.music

  return [
    ...(music
      ? [
          {
            key: 'music',
            icon: Music,
            name: trackName(music.assetId),
            what: { kind: 'music' } as const,
            off: () => dispatch({ type: 'PLAY_MUSIC', track: null }),
          },
        ]
      : []),
    ...audio.ambient
      .filter((a) => a.linkId === null)
      .map((a) => ({
        key: a.id,
        icon: AudioLines,
        name: trackName(a.assetId),
        what: { kind: 'ambient', id: a.id } as const,
        off: () => dispatch({ type: 'STOP_AMBIENT', id: a.id }),
      })),
    // Under a map they are not seen: they can wait.
    ...(map ? [] : effects)
      .filter((e) => !chosen.some((c) => c.effect === e.effect))
      .map(({ effect }) => ({
        key: effect,
        icon: CloudRain,
        name: nameOf(effect),
        what: { kind: 'effect', effect } as const,
        off: () => onAir.effect(effect, false),
      })),
  ]
}

type Note = { text: string; problem?: boolean }

/** What was added on the fly: gone at the next scene, unless the GM keeps it in this one. */
function Additions({
  additions,
  onNote,
  onGone,
}: {
  additions: Added[]
  onNote: (note: Note | null) => void
  /** The row pressed is about to go: the focus needs another place. */
  onGone: () => void
}) {
  const { t } = useTranslation()
  const overMap = useShowStore((s) => s.show.map?.under != null)
  const sceneName = useShowStore((s) => (s.show.mode === 'scene' ? s.show.live?.name : null))
  const scene = overMap ? null : (sceneName ?? null)
  const keep = async ({ what, name }: Added) => {
    onNote(null)
    onGone()
    const kept = await keepInScene(what).catch((error: unknown) => {
      console.error('Could not keep it in the scene', error)
      return false
    })
    onNote(
      kept
        ? { text: t('stage.quickAdd.kept', { name, scene }) }
        : { text: t('stage.quickAdd.notKept', { name }), problem: true },
    )
  }

  return (
    <section aria-label={t('stage.quickAdd.added')} className="flex flex-col gap-2">
      <h3 className={TITLE}>{t('stage.quickAdd.added')}</h3>
      <ul className="flex max-h-32 flex-col gap-1.5 overflow-y-auto p-px">
        {additions.map((added) => (
          <li key={added.key} aria-label={added.name} className="flex items-center gap-2">
            <added.icon className="h-4 w-4 shrink-0 text-accent-ink" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-sm text-ink" title={added.name}>
              {added.name}
            </span>
            {scene !== null && (
              <Button
                size="sm"
                aria-label={t('stage.quickAdd.keepOf', { name: added.name })}
                title={t('stage.quickAdd.keepHint', { scene })}
                onClick={() => void keep(added)}
              >
                <Pin className="h-4 w-4" aria-hidden="true" />
                {t('stage.quickAdd.keep')}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="w-8 px-0!"
              aria-label={t('audio.remove', { name: added.name })}
              title={t('audio.remove', { name: added.name })}
              onClick={() => {
                onGone()
                added.off()
              }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">
        {t(
          overMap
            ? 'stage.quickAdd.untilMapCloses'
            : scene === null
              ? 'stage.quickAdd.untilNext'
              : 'stage.quickAdd.untilNextScene',
        )}
      </p>
    </section>
  )
}

/** Music, ambient sounds and effects of the library, or new ones: a press and they are on air. */
function QuickAddPanel() {
  const { t } = useTranslation()
  const { audio, effects, cue, map } = useShowStore((s) => s.show)
  const [tab, setTab] = useState<'music' | 'ambient' | 'effects'>('music')
  const [note, setNote] = useState<Note | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const onAir = useOnAir()
  const additions = useAdditions()
  const tracks = useAssets('music') ?? []
  const { groups, nameOf } = useAmbientEffects()
  const full = audio.ambient.length >= MAX_AMBIENT

  /** A new file goes on air at once, unless the GM moved on while it was being stored. */
  const uploaded = (asset: AssetMeta, play: () => void) => {
    if (showStore.getState().show.cue === cue) play()
    else setNote({ text: t('stage.quickAdd.onlyStored', { name: asset.name }) })
  }
  const pick = (id: AssetId, playing: readonly AssetId[], set: typeof onAir.music) => {
    const asset = tracks.find((a) => a.id === id)
    if (asset) set(asset, !playing.includes(id))
  }
  const music = audio.music ? [audio.music.assetId] : []
  const ambient = audio.ambient.map((a) => a.assetId)

  /** Every kind as tall as the others: the panel opens upwards, and its tabs must not move. */
  const content = (list: ReactNode, uploadButton: ReactNode) => (
    <div className="flex h-96 flex-col gap-3">
      <div className="-m-1 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-1">{list}</div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {uploadButton}
        <span className="min-w-0 flex-1 text-xs text-muted">{t('stage.quickAdd.uploadHint')}</span>
      </div>
    </div>
  )

  return (
    <div ref={panel} className="flex flex-col gap-4">
      {additions.length > 0 && (
        <Additions
          additions={additions}
          onNote={setNote}
          onGone={() =>
            panel.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus()
          }
        />
      )}
      <p
        role="status"
        className={
          note ? `text-sm ${note.problem ? 'text-danger-ink' : 'text-ink-soft'}` : 'sr-only'
        }
      >
        {note?.text}
      </p>
      <EditorTabs
        label={t('stage.quickAdd.kinds')}
        value={map && tab === 'effects' ? 'music' : tab}
        onChange={setTab}
        tabs={[
          {
            key: 'music',
            label: t('audio.music'),
            content: content(
              <LibraryChooser
                role="music"
                value={music}
                empty={t('stage.quickAdd.emptyMusic')}
                onPick={(id) => pick(id, music, onAir.music)}
              />,
              <UploadButton
                role="music"
                label={t('audio.addMusic')}
                onUploaded={(asset) => uploaded(asset, () => onAir.music(asset, true))}
              />,
            ),
          },
          {
            key: 'ambient',
            label: t('stage.quickAdd.ambient'),
            content: content(
              <>
                {full && (
                  <p className="text-sm text-warning-note">
                    {t('stage.quickAdd.full', { max: MAX_AMBIENT })}
                  </p>
                )}
                <LibraryChooser
                  role="music"
                  use="ambient"
                  value={ambient}
                  full={full}
                  empty={t('stage.quickAdd.emptyAmbient')}
                  onPick={(id) => pick(id, ambient, onAir.ambient)}
                />
              </>,
              <UploadButton
                role="music"
                use="ambient"
                label={t('audio.addAmbient')}
                disabled={full}
                onUploaded={(asset) => uploaded(asset, () => onAir.ambient(asset, true))}
              />,
            ),
          },
          {
            key: 'effects',
            // A map covers them.
            hidden: map !== null,
            label: t('stage.onAir.effects'),
            content: content(
              <>
                {groups
                  .filter((g) => g.refs.length > 0)
                  .map((group) => (
                    <div
                      key={group.kind}
                      role="group"
                      aria-label={t(`ambience.kinds.${group.kind}`)}
                      className="flex flex-col gap-1.5"
                    >
                      <h4 className="text-xs font-medium text-muted" aria-hidden="true">
                        {t(`ambience.kinds.${group.kind}`)}
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {group.refs.map((ref) => {
                          const on = effects.some((e) => e.effect === ref)
                          return (
                            <EffectChip
                              key={ref}
                              name={nameOf(ref)}
                              on={on}
                              onToggle={() => onAir.effect(ref, !on)}
                            />
                          )
                        })}
                      </div>
                    </div>
                  ))}
              </>,
              <UploadButton
                role="overlay"
                label={t('stage.quickAdd.addVideo')}
                onUploaded={(asset) =>
                  uploaded(asset, () => onAir.effect(ambientAssetRef(asset.id), true))
                }
              />,
            ),
          },
        ]}
      />
    </div>
  )
}

/** Adds music, sounds and effects to whatever is on air, prepared or not (A). */
export function QuickAddButton({ ref }: { ref: RefObject<HTMLDivElement | null> }) {
  const { t } = useTranslation()
  return (
    <div ref={ref}>
      <Popover
        label={t('stage.quickAdd.title')}
        title={t('stage.quickAdd.hint')}
        triggerClassName={`${QUICK_COMMAND} ${WINDOW_OFF}`}
        panelClassName="w-[min(24rem,calc(100vw-2rem))]"
        trigger={
          <>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('stage.quickAdd.title')}
            <kbd className={KBD} aria-hidden="true">
              A
            </kbd>
          </>
        }
      >
        <QuickAddPanel />
      </Popover>
    </div>
  )
}
