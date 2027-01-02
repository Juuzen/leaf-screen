import type { MapSnapshot, MapView } from '@/domain'

import { STAGE_HEIGHT, STAGE_WIDTH } from '../stage/stageScale'
import { MapFrame } from './MapFrame'
import { MapLegend } from './MapLegend'

const STAGE = { width: STAGE_WIDTH, height: STAGE_HEIGHT }

/** What the players see of a map, on the whole stage. */
export function MapScreen({
  map,
  view,
  onReady,
}: {
  map: MapSnapshot
  view: MapView
  onReady?: () => void
}) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      <MapFrame
        picture={map.picture}
        grid={map.grid}
        showGrid={map.showGrid}
        levels={map.levels}
        view={view}
        frame={STAGE}
        smooth
        onReady={onReady}
      />
      {map.levels && <MapLegend levels={map.levels} />}
    </div>
  )
}
