import { useTranslation } from 'react-i18next'

import { library } from '@/app/library/library'
import type { WorldMap } from '@/domain'
import { Toggle } from '@/shared/ui/fields'

import { CellName } from '../maps/CellName'
import { MapPad } from '../maps/MapPad'
import { setFollow, setMapView, useMapStage } from './mapStage'

/** The shape of the players' screen. */
const SCREEN = { width: 1920, height: 1080 }

type LayersProps = {
  title: string
  showGrid: boolean
  showLevels: boolean
  levelsHint?: string
  /** One switch beside the other, where the height is short. */
  inline?: boolean
  onChange: (changes: { showGrid?: boolean; showLevels?: boolean }) => void
}

/** Grid and levels, for one of the two screens. The levels bring the grid: its switch waits, on. */
function Layers({ title, showGrid, showLevels, levelsHint, inline, onChange }: LayersProps) {
  const { t } = useTranslation()
  return (
    <fieldset className={`grid gap-2.5 ${inline ? 'grid-cols-2' : ''}`}>
      <legend className="mb-2 text-xs font-semibold tracking-wider text-muted uppercase">
        {title}
      </legend>
      <Toggle
        label={t('maps.regia.grid')}
        description={showLevels ? t('maps.regia.gridWithLevels') : undefined}
        checked={showGrid || showLevels}
        disabled={showLevels}
        onChange={(on) => onChange({ showGrid: on })}
      />
      <Toggle
        label={t('maps.regia.levels')}
        description={levelsHint}
        checked={showLevels}
        onChange={(on) => onChange({ showLevels: on })}
      />
    </fieldset>
  )
}

export function MyLayers() {
  const { t } = useTranslation()
  const showGrid = useMapStage((s) => s.showGrid)
  const showLevels = useMapStage((s) => s.showLevels)
  return (
    <Layers
      title={t('maps.regia.mine')}
      showGrid={showGrid}
      showLevels={showLevels}
      onChange={(changes) => useMapStage.setState(changes)}
    />
  )
}

/** What the players see over the picture: kept in the map, and at once on their screen. */
export function PlayerLayers({ map, inline }: { map: WorldMap; inline?: boolean }) {
  const { t } = useTranslation()
  return (
    <Layers
      title={t('maps.regia.theirs')}
      showGrid={map.showGrid}
      showLevels={map.showLevels}
      levelsHint={t('maps.regia.levelsHint')}
      inline={inline}
      onChange={(changes) => void library.updateMap(map.id, changes)}
    />
  )
}

export function FollowToggle() {
  const { t } = useTranslation()
  const follow = useMapStage((s) => s.follow)
  return <Toggle label={t('maps.regia.follow')} checked={follow} onChange={setFollow} />
}

/** The selected map in the shape of the players' screen: framing it frames theirs. */
export function StageMap({ map }: { map: WorldMap }) {
  const { t } = useTranslation()
  const { view, showGrid, showLevels } = useMapStage()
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
    >
      {(hovered) => (hovered === null ? t('maps.panHint') : <CellName value={hovered} map={map} />)}
    </MapPad>
  )
}
