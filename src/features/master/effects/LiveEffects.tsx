import { CloudRain } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useAssets } from '@/app/library/assetHooks'
import { useBattleStore, useShowStore } from '@/app/store'
import { ambientAssetId, ambientName, type AmbientRef, type SceneEffect } from '@/domain'
import { Slider } from '@/shared/ui/fields'
import { Popover } from '@/shared/ui/Popover'

import { QUICK_COMMAND, WINDOW_OFF, WINDOW_ON } from '../stage/windowButton'

/** The effects chosen in the editor: one press shows or hides one; those shown have their opacity. */
function EffectSwitches({ chosen }: { chosen: readonly SceneEffect[] }) {
  const { t } = useTranslation()
  const shown = useShowStore((s) => s.show.effects)
  const dispatch = useShowStore((s) => s.dispatch)
  const videos = useAssets('overlay') ?? []
  const nameOf = (ref: AmbientRef) => {
    const name = ambientName(ref)
    if (name) return t(`ambience.names.${name}`)
    return videos.find((v) => v.id === ambientAssetId(ref))?.name ?? t('assets.missing')
  }
  const opacityOf = (ref: AmbientRef) => shown.find((e) => e.effect === ref)?.opacity ?? null
  /** Always in the order of the scene, so one shown again goes back to its own depth. */
  const set = (ref: AmbientRef, to: number | null) =>
    dispatch({
      type: 'SET_EFFECTS',
      effects: chosen.flatMap(({ effect }) => {
        const opacity = effect === ref ? to : opacityOf(effect)
        return opacity === null ? [] : [{ effect, opacity }]
      }),
    })

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={t('ambience.title')} className="flex flex-wrap gap-1.5">
        {chosen.map(({ effect, opacity }) => {
          const on = opacityOf(effect) !== null
          return (
            <button
              key={effect}
              type="button"
              aria-pressed={on}
              onClick={() => set(effect, on ? null : opacity)}
              className={`h-8 max-w-full truncate rounded-md px-2.5 text-sm ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 ${
                on
                  ? 'bg-indigo-500/20 text-white ring-indigo-400'
                  : 'bg-slate-950 text-slate-300 ring-slate-700 hover:bg-slate-800'
              }`}
            >
              {nameOf(effect)}
            </button>
          )
        })}
      </div>
      {shown.length > 0 && (
        <ul aria-label={t('ambience.on')} className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {shown.map(({ effect, opacity }) => (
            <li key={effect}>
              <Slider
                label={nameOf(effect)}
                min={1}
                max={100}
                value={opacity}
                format={(v) => `${v}%`}
                onChange={(next) => set(effect, next)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Shows and hides the effects of what is on air; nothing to press when it has none. */
export function LiveEffectsButton() {
  const { t } = useTranslation()
  const { mode, live, effects } = useShowStore((s) => s.show)
  const encounter = useBattleStore((s) => s.battle.effects)
  const chosen = mode === 'battle' ? encounter : (live?.effects ?? [])
  const none = chosen.length === 0
  return (
    <Popover
      label={t('ambience.title')}
      title={t(none ? 'ambience.liveNone' : 'ambience.live')}
      disabled={none}
      align="start"
      triggerClassName={`${QUICK_COMMAND} ${effects.length > 0 ? WINDOW_ON : WINDOW_OFF}`}
      panelClassName="w-[min(28rem,calc(100vw-2rem))]"
      trigger={
        <>
          <CloudRain className="h-4 w-4" aria-hidden="true" />
          {t('stage.onAir.effects')}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-slate-400">{t('ambience.liveHint')}</p>
        <EffectSwitches chosen={chosen} />
      </div>
    </Popover>
  )
}
