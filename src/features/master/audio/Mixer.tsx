import { Square } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAssets } from '@/app/library/assetHooks'
import { showStore, useBattleStore, useShowStore } from '@/app/store'
import type { AmbientTrack, AssetId } from '@/domain'
import { Button } from '@/shared/ui/Button'
import { Toggle } from '@/shared/ui/fields'

import { useSetAudio } from '../screen/useSetAudio'
import { useChosenAudio } from '../stage/onAirContent'
import { LoopFields, PausesFields, VolumeSlider } from './TrackFields'

const TITLE = 'text-xs font-medium tracking-wide text-slate-400 uppercase'

/** Four volumes: everything, music, ambient sounds, effects. */
function Channels() {
  const { t } = useTranslation()
  const levels = useBattleStore((s) => s.battle.presentation.audio)
  const setAudio = useSetAudio()
  return (
    <div className="grid grid-cols-2 gap-x-5 gap-y-3">
      <VolumeSlider
        label={t('audio.channels.master')}
        value={levels.masterVolume}
        onChange={(masterVolume) => setAudio({ masterVolume })}
      />
      <VolumeSlider
        label={t('audio.channels.music')}
        value={levels.musicVolume}
        onChange={(musicVolume) => setAudio({ musicVolume })}
      />
      <VolumeSlider
        label={t('audio.channels.ambient')}
        value={levels.ambientVolume}
        onChange={(ambientVolume) => setAudio({ ambientVolume })}
      />
      <VolumeSlider
        label={t('audio.channels.sfx')}
        value={levels.sfxVolume}
        onChange={(sfxVolume) => setAudio({ sfxVolume })}
      />
    </div>
  )
}

type NameOf = (id: AssetId) => string

/** The tracks of the scene or the encounter, one at a time, and the music in progress. */
function MusicNow({ nameOf }: { nameOf: NameOf }) {
  const { t } = useTranslation()
  const offered = useChosenAudio()?.music ?? []
  const { music, intro } = useShowStore((s) => s.show.audio)
  const dispatch = useShowStore((s) => s.dispatch)

  return (
    <section aria-label={t('audio.music')} className="flex flex-col gap-2.5">
      <h3 className={TITLE}>{t('audio.music')}</h3>
      {intro && (
        <p className="text-sm text-amber-200">
          {t('audio.introPlaying', { name: nameOf(intro.assetId) })}
        </p>
      )}
      {offered.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {offered.map((track) => {
            const on = music !== null && music.linkId === track.linkId
            return (
              <button
                key={track.linkId}
                type="button"
                aria-pressed={on}
                onClick={() => dispatch({ type: 'PLAY_MUSIC', track: on ? null : track })}
                className={`h-8 max-w-full truncate rounded-md px-2.5 text-sm ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-indigo-400 ${
                  on
                    ? 'bg-indigo-500/20 text-white ring-indigo-400'
                    : 'bg-slate-950 text-slate-300 ring-slate-700 hover:bg-slate-800'
                }`}
              >
                {nameOf(track.assetId)}
              </button>
            )
          })}
        </div>
      )}
      {music ? (
        <div className="flex flex-col gap-2 rounded-lg bg-slate-950/60 p-3 ring-1 ring-slate-800">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-100">
              {nameOf(music.assetId)}
            </span>
            <Button size="sm" onClick={() => dispatch({ type: 'PLAY_MUSIC', track: null })}>
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              {t('audio.stopMusic')}
            </Button>
          </div>
          <VolumeSlider
            label={t('audio.volume')}
            value={music.volume}
            onChange={(volume) => dispatch({ type: 'SET_MUSIC', changes: { volume } })}
          />
          <LoopFields
            value={music}
            onChange={(changes) => dispatch({ type: 'SET_MUSIC', changes })}
          />
        </div>
      ) : (
        <p className="text-sm text-slate-400">{t('audio.noMusic')}</p>
      )}
    </section>
  )
}

/** One ambient sound: on or off; while it plays, its volume and pauses. */
function AmbientRow({
  track,
  addedId,
  name,
}: {
  track: AmbientTrack
  /** Added on the fly: no link of the scene, only the id it plays with. */
  addedId?: string
  name: string
}) {
  const { t } = useTranslation()
  const dispatch = useShowStore((s) => s.dispatch)
  const playing = useShowStore((s) =>
    s.show.audio.ambient.find((a) => (addedId ? a.id === addedId : a.linkId === track.linkId)),
  )
  return (
    <li
      aria-label={name}
      className="flex flex-col gap-2 rounded-lg bg-slate-950/60 p-3 ring-1 ring-slate-800"
    >
      <Toggle
        label={name}
        checked={playing !== undefined}
        onChange={() =>
          dispatch(
            playing
              ? { type: 'STOP_AMBIENT', id: playing.id }
              : { type: 'ADD_AMBIENT', id: addedId ?? crypto.randomUUID(), track },
          )
        }
      />
      {playing && (
        <>
          <VolumeSlider
            label={t('audio.volume')}
            value={playing.volume}
            onChange={(volume) =>
              dispatch({ type: 'SET_AMBIENT', id: playing.id, changes: { volume } })
            }
          />
          <PausesFields
            value={playing.pauses}
            onChange={(pauses) =>
              dispatch({ type: 'SET_AMBIENT', id: playing.id, changes: { pauses } })
            }
          />
        </>
      )}
    </li>
  )
}

/**
 * What the players hear, adjusted live until the next scene: the channels, the music and the
 * ambient sounds chosen in the editor, and those added on the fly (from the Regia).
 */
export function Mixer() {
  const { t } = useTranslation()
  const assets = useAssets('music') ?? []
  const nameOf: NameOf = (id) => assets.find((a) => a.id === id)?.name ?? t('assets.missing')
  const ambient = useChosenAudio()?.ambient ?? []
  // As the mixer opened: one added on the fly and stopped here can still start again.
  const [opened] = useState(() => showStore.getState().show.audio.ambient)
  const added = opened.filter(
    (a) => a.linkId === null && !ambient.some((track) => track.linkId === a.id),
  )

  return (
    <div className="flex flex-col gap-5">
      <Channels />
      <MusicNow nameOf={nameOf} />
      <section aria-label={t('audio.ambient')} className="flex flex-col gap-2.5">
        <h3 className={TITLE}>{t('audio.ambient')}</h3>
        {ambient.length + added.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {ambient.map((track) => (
              <AmbientRow key={track.linkId} track={track} name={nameOf(track.assetId)} />
            ))}
            {added.map((track) => (
              <AmbientRow
                key={track.id}
                track={track}
                addedId={track.id}
                name={nameOf(track.assetId)}
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-400">{t('audio.emptyAmbient')}</p>
        )}
      </section>
    </div>
  )
}
