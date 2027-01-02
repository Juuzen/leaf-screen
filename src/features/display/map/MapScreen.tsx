import type { LiveTravel, MapSnapshot, MapView } from '@/domain'

import { STAGE_HEIGHT, STAGE_WIDTH } from '../stage/stageScale'
import { MapFrame } from './MapFrame'
import { MapLegend } from './MapLegend'
import { MapName } from './MapName'
import { MapTexts } from './MapTexts'
import { TravelLayer } from './TravelLayer'

const STAGE = { width: STAGE_WIDTH, height: STAGE_HEIGHT }

/** What the players see of a map, on the whole stage. */
export function MapScreen({
  map,
  view,
  travel,
  onReady,
}: {
  map: MapSnapshot
  view: MapView
  /** The journey on this map, if there is one. */
  travel: LiveTravel | null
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
        party={map.party}
        fog={map.fog}
        texts={<MapTexts texts={map.texts} picture={map.picture} />}
        travel={travel}
        frame={STAGE}
        smooth
        onReady={onReady}
      />
      {map.showName && <MapName name={map.name} />}
      {map.levels && (
        // It makes way for the banner of an outcome, which would cross it.
        <div
          className={`transition-opacity duration-300 ${travel?.phase === 'outcome' ? 'opacity-0' : ''}`}
        >
          <MapLegend levels={map.levels} />
        </div>
      )}
      <TravelLayer travel={travel} levels={map.levels} picture={map.picture} view={view} />
    </div>
  )
}
