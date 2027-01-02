import { Moon, Music, X } from 'lucide-react'
import { useId, useMemo, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'

import { useAssetMeta } from '@/app/library/assetHooks'
import { enterBattle } from '@/app/show/battleLink'
import { battleStore, useBattleStore, useShowStore } from '@/app/store'
import { isResting, projectForPlayers } from '@/domain'
import { ProgramScreen, ScaledStage } from '@/features/display'

import { LiveEffectsButton } from '../effects/LiveEffects'
import { LiveSoundButton } from './LiveSound'
import { LiveTextsButton } from './LiveTextControls'
import { QuickAddButton } from './QuickAdd'
import { WINDOW_BUTTON, WINDOW_OFF, WINDOW_ON } from './windowButton'

/** What the players see now, in a few words. */
function useOnAirStatus(): string {
  const { t } = useTranslation()
  const show = useShowStore((s) => s.show)
  const phase = useBattleStore((s) => s.battle.phase)
  if (show.blackout.on) return t('stage.onAir.blackout')
  if (isResting(show)) return t('stage.onAir.rest')
  if (show.map) return show.map.name
  if (show.mode === 'scene' && show.live) return show.live.name
  if (show.mode === 'battle') {
    return t(phase === 'ended' ? 'stage.onAir.ended' : 'stage.onAir.battle')
  }
  return t('stage.onAir.nothing')
}

/**
 * While a battle is on (or just ended) and a scene was on air before it, the GM can show
 * either: the battle keeps running behind the scene.
 */
function ProgramSwitch() {
  const { t } = useTranslation()
  const phase = useBattleStore((s) => s.battle.phase)
  const live = useShowStore((s) => s.show.live)
  const mode = useShowStore((s) => s.show.mode)
  const dispatch = useShowStore((s) => s.dispatch)
  // An intro always plays to its end: no going back to the scene before that.
  if (phase === 'idle' || phase === 'intro' || !live) return null

  const option = (on: boolean, label: string, onClick: () => void) => (
    <button
      type="button"
      aria-pressed={on}
      // Already on the screen: showing it again would start its fade and its music over.
      onClick={() => !on && onClick()}
      className={`${WINDOW_BUTTON} min-w-0 flex-1 ${on ? WINDOW_ON : WINDOW_OFF}`}
    >
      <span className="truncate">{label}</span>
    </button>
  )
  return (
    <div role="group" aria-label={t('stage.onAir.show')} className="flex gap-1.5">
      {option(mode === 'scene', live.name, () => dispatch({ type: 'EXIT_BATTLE' }))}
      {option(mode === 'battle', t('stage.onAir.battleShort'), () =>
        dispatch(enterBattle(battleStore.getState().battle)),
      )}
    </div>
  )
}

/** What the players hear now: the track, the video's own sound, or nothing. */
function NowPlaying() {
  const { t } = useTranslation()
  const show = useShowStore((s) => s.show)
  const muted = useBattleStore((s) => s.battle.presentation.audio.muted)
  // A rest has its own music, and nothing else is heard.
  const rest = show.rest?.fade ?? null
  const track = useAssetMeta((rest ?? show.audio.intro ?? show.audio.music)?.assetId ?? null)
  const ambient = rest ? 0 : show.audio.ambient.length
  const videoSound =
    !rest && show.mode === 'scene' && !show.map?.under && (show.live?.media?.videoAudio ?? false)
  const playing = [
    track?.name,
    ambient > 0 ? t('stage.onAir.ambient', { count: ambient }) : null,
    videoSound ? t('stage.onAir.videoSound') : null,
  ].filter(Boolean)
  // Muted, or blacked out with the music: it is playing, but nobody hears it.
  const quiet = muted || (show.blackout.on && show.blackout.withAudio)

  return (
    <p className="flex min-w-0 items-center gap-1.5 text-xs [text-shadow:none]">
      <Music className="h-3.5 w-3.5 shrink-0 text-window-muted" aria-hidden="true" />
      <span className="sr-only">{t('stage.onAir.music')}:</span>
      <span
        className={`truncate ${playing.length === 0 || quiet ? 'text-window-muted/70' : 'text-window-ink'}`}
      >
        {playing.length > 0 ? playing.join(' · ') : t('stage.onAir.noMusic')}
      </span>
    </p>
  )
}

/** The way back to the scene under a map, with the scene's texts, effects and sound. */
function CloseMapButton() {
  const { t } = useTranslation()
  const open = useShowStore((s) => s.show.map !== null)
  const scene = useShowStore((s) => s.show.live?.name)
  const dispatch = useShowStore((s) => s.dispatch)
  if (!open) return null
  return (
    <button
      type="button"
      onClick={() => dispatch({ type: 'CLOSE_MAP' })}
      className={`${WINDOW_BUTTON} ${WINDOW_ON}`}
    >
      <X className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="shrink-0">{t('maps.regia.closeMap')}</span>
      {scene && (
        <span className="min-w-0 truncate text-xs font-medium opacity-80">
          {t('maps.regia.over', { scene })}
        </span>
      )}
    </button>
  )
}

/** The blackout, always at hand (B). */
function BlackoutButton() {
  const { t } = useTranslation()
  const dark = useShowStore((s) => s.show.blackout.on)
  const dispatch = useShowStore((s) => s.dispatch)
  return (
    <button
      type="button"
      aria-pressed={dark}
      aria-keyshortcuts="B"
      aria-label={t('stage.onAir.blackout')}
      title={t('stage.onAir.blackoutHint')}
      onClick={() => dispatch({ type: 'SET_BLACKOUT', on: !dark })}
      className={`${WINDOW_BUTTON} w-9 shrink-0 px-0! ${
        dark ? 'bg-black text-window-strong ring-2 ring-white/70' : WINDOW_OFF
      }`}
    >
      <Moon className="h-4 w-4" aria-hidden="true" />
    </button>
  )
}

/**
 * What the GM changes on the fly: texts, effects, sound, and what to add to them. Each opens
 * its own panel.
 */
function QuickCommands({ addRef }: { addRef: RefObject<HTMLDivElement | null> }) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1.5">
      <h3
        id={id}
        className="text-xs font-semibold tracking-wider text-window-muted/80 uppercase [text-shadow:none] short:sr-only"
      >
        {t('stage.onAir.quickCommands')}
      </h3>
      <div className="grid grid-cols-3 gap-1.5">
        <LiveTextsButton />
        <LiveEffectsButton />
        <LiveSoundButton />
      </div>
      <QuickAddButton ref={addRef} />
    </section>
  )
}

/**
 * The program monitor: exactly what the player screen shows, in the JRPG window, with a rose
 * tally frame. The blackout sits in its corner; under it, scene or battle and the quick commands.
 */
export function OnAirPanel({ addRef }: { addRef: RefObject<HTMLDivElement | null> }) {
  const { t } = useTranslation()
  const battle = useBattleStore((s) => s.battle)
  const show = useShowStore((s) => s.show)
  const visible = useMemo(() => projectForPlayers(battle), [battle])
  const status = useOnAirStatus()
  const id = useId()

  return (
    <section
      aria-labelledby={id}
      className="jrpg-window flex h-auto flex-col gap-2.5 px-4 py-3 [--ornament-zoom:var(--ornament-tight)] short:gap-2 short:py-2.5"
    >
      <header className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id={id} className="flex min-w-0 items-baseline gap-2">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 translate-y-[-1px] self-center rounded-full bg-tally"
            />
            <span className="shrink-0 text-xs font-bold tracking-wider whitespace-nowrap text-tally-ink uppercase">
              {t('stage.onAir.title')}
            </span>
            <span className="truncate font-display text-sm font-semibold tracking-wide">
              {status}
            </span>
          </h2>
          <NowPlaying />
        </div>
        <BlackoutButton />
      </header>
      {/* Above the monitor: there it stays in sight on a laptop too. */}
      <CloseMapButton />
      <div aria-hidden="true" className="pointer-events-none rounded-lg ring-3 ring-tally">
        <ScaledStage>
          <ProgramScreen battle={visible} show={show} />
        </ScaledStage>
      </div>
      <ProgramSwitch />
      <QuickCommands addRef={addRef} />
    </section>
  )
}
