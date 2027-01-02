import { useTranslation } from 'react-i18next'
import { useParams, useSearchParams } from 'react-router'

import { library } from '@/app/library/library'
import { useLiveQuery } from '@/app/library/liveQuery'

import { MapEditor, MapEditorTopBar } from './MapEditor'

/** One map of the world, on its own page. */
export function MapEditorPage() {
  const { t } = useTranslation()
  const { mapId = '' } = useParams()
  const [params] = useSearchParams()
  // undefined while loading, null when there is no such map (deleted, old link).
  const map = useLiveQuery(async () => (await library.getMap(mapId)) ?? null, `map:${mapId}`)
  if (map === undefined) return null
  if (map === null) {
    return (
      <section aria-labelledby="map-editor-title" className="flex flex-col gap-6">
        <MapEditorTopBar />
        <p className="text-sm text-muted">{t('maps.missing')}</p>
      </section>
    )
  }
  return <MapEditor key={map.id} map={map} autoFocusName={params.get('new') === '1'} />
}
