import { Eye, EyeOff, Footprints, RotateCcw } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import {
  FOG_STYLES,
  MAX_FOG_CELLS,
  MIN_FOG_FADE,
  MIN_FOG_OPACITY,
  type Fog,
  type FogMark,
  type MapCells,
  type WorldMap,
} from '@/domain'
import { useTheme } from '@/shared/theme/themeStore'
import { Button } from '@/shared/ui/Button'
import { Toggle } from '@/shared/ui/fields'

import { Exact } from './Exact'
import { CHOICE, CHOICE_OFF, CHOICE_ON, LABEL } from './styles'
import { useFogSamples } from './useFogSamples'

/** What the next stroke leaves on the cells; `auto` gives them back to the party. */
const BRUSHES = [
  { id: 'open', Icon: Eye },
  { id: 'closed', Icon: EyeOff },
  { id: 'auto', Icon: Footprints },
] as const

function Styles({
  value,
  pictureUrl,
  shown,
  onChange,
}: {
  shown: boolean
  value: Fog['style']
  pictureUrl: string | null
  onChange: (style: Fog['style']) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const pixel = useTheme((s) => s.finish === 'pixel')
  const samples = useFogSamples(pixel, shown)
  return (
    <div className="flex flex-col gap-1.5">
      <span id={id} className={LABEL}>
        {t('maps.fog.style')}
      </span>
      <div role="group" aria-labelledby={id} className="grid grid-cols-3 gap-2">
        {FOG_STYLES.map((style) => {
          const layers = [samples[style], pictureUrl].flatMap((url) => (url ? `url("${url}")` : []))
          return (
            <button
              key={style}
              type="button"
              aria-pressed={value === style}
              onClick={() => onChange(style)}
              className={`${CHOICE} flex flex-col overflow-hidden text-sm ${value === style ? CHOICE_ON : CHOICE_OFF}`}
            >
              <span
                aria-hidden="true"
                className="aspect-8/5 w-full bg-well"
                style={{
                  // A close piece of the map, under a fog as large as the button.
                  backgroundSize: samples[style] ? 'cover, 500%' : '500%',
                  backgroundPosition: '35% 45%',
                  backgroundImage: layers.join(', ') || undefined,
                  imageRendering: pixel ? 'pixelated' : undefined,
                }}
              />
              <span className="w-full px-1 py-1.5 text-center">
                {t(`maps.fog.styles.${style}`)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

type Props = {
  map: Pick<WorldMap, 'showFog' | 'fog'> & Pick<MapCells, 'marks' | 'visited'>
  onChange: (changes: Partial<Props['map']>) => void
  pictureUrl: string | null
  /** The tab is the one in sight. */
  shown: boolean
  /** The party is on this map. */
  here: boolean
  /** null gives the cells back to the party. */
  brush: FogMark | null
  onBrush: (brush: FogMark | null) => void
}

/** How the fog hides this map from the players, and what the GM decides of it by hand. */
export function FogTab({ map, onChange, pictureUrl, shown, here, brush, onBrush }: Props) {
  const { t } = useTranslation()
  const { fog, marks, visited } = map
  const set = (changes: Partial<Fog>) => onChange({ fog: { ...fog, ...changes } })
  const cells = (count: number) => t('maps.fog.cells', { count })
  const walked = Object.keys(visited).length
  const marked = (mark: FogMark) => Object.values(marks).filter((m) => m === mark).length
  return (
    <div className="flex flex-col gap-5">
      <Toggle
        label={t('maps.fog.show')}
        description={t('maps.fog.showHint')}
        checked={map.showFog}
        onChange={(showFog) => onChange({ showFog })}
      />
      {!here && <p className="text-sm text-soft">{t('maps.fog.away')}</p>}
      <Styles
        value={fog.style}
        pictureUrl={pictureUrl}
        shown={shown}
        onChange={(style) => set({ style })}
      />
      <Exact
        label={t('maps.fog.clear')}
        unit={t('maps.fog.halves', { count: fog.clear })}
        value={fog.clear}
        min={0}
        max={MAX_FOG_CELLS}
        onChange={(clear) => set({ clear })}
      />
      <Exact
        label={t('maps.fog.fade')}
        unit={cells(fog.fade)}
        value={fog.fade}
        min={MIN_FOG_FADE}
        max={MAX_FOG_CELLS}
        onChange={(fade) => set({ fade })}
      />
      <Exact
        label={t('maps.fog.halo')}
        unit={cells(fog.halo)}
        value={fog.halo}
        min={0}
        max={MAX_FOG_CELLS}
        onChange={(halo) => set({ halo })}
      />
      <Exact
        label={t('maps.fog.opacity')}
        unit="%"
        value={fog.opacity}
        min={MIN_FOG_OPACITY}
        max={100}
        onChange={(opacity) => set({ opacity })}
      />

      <div className="flex flex-col gap-2.5 border-t border-line pt-4">
        <Toggle
          label={t('maps.fog.keep')}
          description={t('maps.fog.keepHint')}
          checked={fog.keep}
          onChange={(keep) => set({ keep })}
        />
        <div className="flex items-center justify-between gap-3 text-sm text-muted tabular-nums">
          {t('maps.fog.visited', { count: walked })}
          <Button
            size="sm"
            variant="ghost"
            disabled={walked === 0}
            onClick={() => onChange({ visited: {} })}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t('maps.fog.forget')}
          </Button>
        </div>
      </div>

      <section className="flex flex-col gap-3 border-t border-line pt-4">
        <h3 className="font-heading text-lg font-bold tracking-wide">{t('maps.fog.byHand')}</h3>
        <p className="text-sm text-soft">{t('maps.fog.byHandHint')}</p>
        <div role="group" aria-label={t('maps.fog.brush')} className="flex flex-col gap-1.5">
          {BRUSHES.map(({ id, Icon }) => {
            const mark = id === 'auto' ? null : id
            return (
              <button
                key={id}
                type="button"
                aria-pressed={brush === mark}
                onClick={() => onBrush(mark)}
                className={`${CHOICE} flex items-center gap-3 px-3 py-2 text-left text-sm ${brush === mark ? CHOICE_ON : CHOICE_OFF}`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="font-semibold">{t(`maps.fog.brushes.${id}`)}</span>
                  <span className="text-muted">{t(`maps.fog.brushHints.${id}`)}</span>
                </span>
                {mark && (
                  <span className="ml-auto shrink-0 text-muted tabular-nums">
                    {t('maps.cells', { count: marked(mark) })}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
