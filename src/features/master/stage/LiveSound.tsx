import { Volume2, VolumeX } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useBattleStore, useShowStore } from '@/app/store'
import { Toggle } from '@/shared/ui/fields'
import { Popover } from '@/shared/ui/Popover'

import { Mixer } from '../audio/Mixer'
import { useSetAudio } from '../screen/useSetAudio'
import { useChosenAudio } from './onAirContent'
import { QUICK_COMMAND, WINDOW_OFF, WINDOW_ON } from './windowButton'

/**
 * Everything about the sound of the player screen; lit while a track plays, rose while muted. A scene with nothing
 * to hear has nothing to adjust; a battle always has its sound effects.
 */
export function LiveSoundButton() {
  const { t } = useTranslation()
  const muted = useBattleStore((s) => s.battle.presentation.audio.muted)
  const { mode, live, map, blackout, audio } = useShowStore((s) => s.show)
  const dispatch = useShowStore((s) => s.dispatch)
  const setAudio = useSetAudio()
  const chosen = useChosenAudio()
  const playing = audio.intro !== null || audio.music !== null || audio.ambient.length > 0
  const silent =
    mode === 'scene' &&
    !playing &&
    !chosen?.music.length &&
    !chosen?.ambient.length &&
    // Under a map with a sound of its own the video is not heard.
    (map?.under != null || !live?.media?.videoAudio)
  const Speaker = muted ? VolumeX : Volume2
  return (
    <Popover
      label={t('stage.onAir.sound')}
      title={t(
        muted ? 'stage.onAir.soundMuted' : silent ? 'stage.onAir.soundNone' : 'audio.mixerHint',
      )}
      // Muted, the way back must stay open.
      disabled={silent && !muted}
      triggerClassName={`${QUICK_COMMAND} ${
        muted ? 'bg-danger text-on-signal' : playing ? WINDOW_ON : WINDOW_OFF
      }`}
      panelClassName="w-[min(28rem,calc(100vw-2rem))]"
      trigger={
        <>
          <Speaker className="h-4 w-4" aria-hidden="true" />
          {t('stage.onAir.sound')}
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-3">
          <Toggle
            label={t('master.liveAudio.mute')}
            description={t('stage.onAir.muteHint')}
            checked={muted}
            onChange={(on) => setAudio({ muted: on })}
          />
          <Toggle
            label={t('stage.onAir.blackoutAudio')}
            description={t('stage.onAir.blackoutAudioHint')}
            checked={blackout.withAudio}
            onChange={(withAudio) => dispatch({ type: 'SET_BLACKOUT', on: blackout.on, withAudio })}
          />
        </div>
        <Mixer />
      </div>
    </Popover>
  )
}
