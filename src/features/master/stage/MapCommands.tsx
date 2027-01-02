import { Eye, EyeOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { library } from '@/app/library/library'
import { setTravelPath } from '@/app/show/travel'
import { useShowStore } from '@/app/store'
import { resolveFog, shownTravel, type WorldMap } from '@/domain'
import { Toggle } from '@/shared/ui/fields'

import { CellName } from '../maps/CellName'
import { MapPad } from '../maps/MapPad'
import { PartyPanel } from '../maps/PartyPanel'
import { CHOICE, CHOICE_OFF, CHOICE_ON } from '../maps/styles'
import { usePartyOn } from '../maps/usePartyOn'
import { setFollow, setMapView, setPlacing, useMapStage } from './mapStage'

/** The shape of the players' screen. */
const SCREEN = { width: 1920, height: 1080 }

const LEGEND = 'mb-2 text-xs font-semibold tracking-wider text-muted uppercase'

/** The levels bring the grid: with them its switch waits, on. */
function GridToggle({
  grid,
  levels,
  onChange,
}: {
  grid: boolean
  levels: boolean
  onChange: (showGrid: boolean) => void
}) {
  const { t } = useTranslation()
  return (
    <span title={levels ? t('maps.regia.gridWithLevels') : undefined}>
      <Toggle
        label={t('maps.regia.grid')}
        checked={grid || levels}
        disabled={levels}
        onChange={onChange}
      />
    </span>
  )
}

export function MyLayers() {
  const { t } = useTranslation()
  const { showGrid, showLevels, showTexts, showFog } = useMapStage()
  const set = useMapStage.setState
  return (
    <fieldset className="grid gap-2.5">
      <legend className={LEGEND}>{t('maps.regia.mine')}</legend>
      <GridToggle grid={showGrid} levels={showLevels} onChange={(on) => set({ showGrid: on })} />
      <Toggle
        label={t('maps.regia.levels')}
        checked={showLevels}
        onChange={(on) => set({ showLevels: on })}
      />
      <Toggle
        label={t('maps.regia.texts')}
        checked={showTexts}
        onChange={(on) => set({ showTexts: on })}
      />
      <Toggle
        label={t('maps.regia.fog')}
        checked={showFog}
        onChange={(on) => set({ showFog: on })}
      />
    </fieldset>
  )
}

/** What the players see over the picture: kept in the map, and at once on their screen. */
export function PlayerLayers({ map }: { map: WorldMap }) {
  const { t } = useTranslation()
  const set = (changes: Partial<WorldMap>) => void library.updateMap(map.id, changes)
  return (
    <fieldset className="grid grid-cols-2 gap-x-3 gap-y-2.5">
      <legend className={LEGEND}>{t('maps.regia.theirs')}</legend>
      <Toggle
        label={t('maps.regia.name')}
        checked={map.showName}
        onChange={(showName) => set({ showName })}
      />
      <Toggle
        label={t('maps.regia.party')}
        checked={map.showParty}
        onChange={(showParty) => set({ showParty })}
      />
      <GridToggle
        grid={map.showGrid}
        levels={map.showLevels}
        onChange={(showGrid) => set({ showGrid })}
      />
      <Toggle
        label={t('maps.regia.texts')}
        checked={map.showTexts}
        onChange={(showTexts) => set({ showTexts })}
      />
      <Toggle
        label={t('maps.regia.levels')}
        checked={map.showLevels}
        onChange={(showLevels) => set({ showLevels })}
      />
      <Toggle
        label={t('maps.regia.fog')}
        checked={map.showFog}
        onChange={(showFog) => set({ showFog })}
      />
    </fieldset>
  )
}

/** Each text of the map, to show to the players or hide: a place is read once it is found. */
export function TextSwitches({ map }: { map: WorldMap }) {
  const { t } = useTranslation()
  if (map.texts.length === 0) return null
  const toggle = (id: string) =>
    void library.updateMap(map.id, ({ texts }) => ({
      texts: texts.map((text) => (text.id === id ? { ...text, visible: !text.visible } : text)),
    }))
  return (
    <fieldset disabled={!map.showTexts} className="group">
      <legend className={LEGEND}>{t('maps.texts.forPlayers')}</legend>
      <div className="flex flex-wrap gap-1.5 group-disabled:opacity-50">
        {map.texts.map((text) => {
          const Icon = text.visible ? Eye : EyeOff
          return (
            <button
              key={text.id}
              type="button"
              aria-pressed={text.visible}
              onClick={() => toggle(text.id)}
              className={`${CHOICE} inline-flex h-8 max-w-56 items-center gap-1.5 px-2.5 text-sm ${
                text.visible ? CHOICE_ON : CHOICE_OFF
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{text.text.trim() || t('texts.untitled')}</span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

/** Where the party is, and how it looks on the maps. A journey on this one has its own place for it. */
export function StageParty({ mapId }: { mapId: string }) {
  const placing = useMapStage((s) => s.placing)
  const travelling = useShowStore((s) => s.show.travel?.mapId === mapId)
  return travelling ? null : <PartyPanel mapId={mapId} placing={placing} onPlacing={setPlacing} />
}

export function FollowToggle() {
  const { t } = useTranslation()
  const follow = useMapStage((s) => s.follow)
  return <Toggle label={t('maps.regia.follow')} checked={follow} onChange={setFollow} />
}

/** The selected map in the shape of the players' screen: framing it frames theirs. */
export function StageMap({ map }: { map: WorldMap }) {
  const { t } = useTranslation()
  const { view, showGrid, showLevels, showTexts, showFog, placing } = useMapStage()
  const { party, moveParty } = usePartyOn(map.id)
  const travel = useShowStore((s) => shownTravel(s.show))
  const here = travel?.mapId === map.id ? travel : null
  if (!map.picture) return null
  return (
    <MapPad
      name={map.name}
      picture={map.picture}
      map={map}
      showGrid={showGrid}
      showLevels={showLevels}
      view={view}
      onView={setMapView}
      frame={SCREEN}
      texts={showTexts ? map.texts : []}
      fog={showFog && map.showFog ? resolveFog(map, party) : null}
      party={party}
      travel={here}
      onPath={here?.phase === 'planning' ? setTravelPath : undefined}
      onPick={
        placing
          ? (place) => {
              moveParty(place)
              setPlacing(false)
            }
          : undefined
      }
    >
      {(hovered) => (hovered === null ? t('maps.panHint') : <CellName value={hovered} map={map} />)}
    </MapPad>
  )
}
