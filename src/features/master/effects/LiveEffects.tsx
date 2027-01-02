import { CloudRain } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useShowStore } from '@/app/store'
import { setLiveEffect, type AmbientRef, type SceneEffect } from '@/domain'
import { Slider } from '@/shared/ui/fields'
import { Popover } from '@/shared/ui/Popover'

import { useChosenEffects } from '../stage/onAirContent'
import { QUICK_COMMAND, WINDOW_OFF, WINDOW_ON } from '../stage/windowButton'
import { useAmbientEffects } from './ambientEffects'
import { EffectChip } from './EffectChip'

/**
 * The effects chosen in the editor, then those added on the fly: one press shows or hides one;
 * those shown have their opacity.
 */
function EffectSwitches({ chosen }: { chosen: readonly SceneEffect[] }) {
  const { t } = useTranslation()
  const shown = useShowStore((s) => s.show.effects)
  const dispatch = useShowStore((s) => s.dispatch)
  const { nameOf } = useAmbientEffects()
  // As the panel opened: one added and hidden here can still be shown again.
  const [opened] = useState(shown)
  const added = opened.filter((e) => !chosen.some((c) => c.effect === e.effect))
  const set = (ref: AmbientRef, opacity: number | null) =>
    dispatch({ type: 'SET_EFFECTS', effects: setLiveEffect(chosen, shown, ref, opacity) })

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={t('ambience.title')} className="flex flex-wrap gap-1.5">
        {[...chosen, ...added].map(({ effect, opacity }) => {
          const on = shown.some((e) => e.effect === effect)
          return (
            <EffectChip
              key={effect}
              name={nameOf(effect)}
              on={on}
              onToggle={() => set(effect, on ? null : opacity)}
            />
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
  const effects = useShowStore((s) => s.show.effects)
  const chosen = useChosenEffects()
  const mapOpen = useShowStore((s) => s.show.map !== null)
  const none = chosen.length === 0 && effects.length === 0
  return (
    <Popover
      label={t('ambience.title')}
      title={t(mapOpen ? 'maps.regia.coversScene' : none ? 'ambience.liveNone' : 'ambience.live')}
      disabled={none || mapOpen}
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
        <p className="text-sm text-muted">{t('ambience.liveHint')}</p>
        <EffectSwitches chosen={chosen} />
      </div>
    </Popover>
  )
}
