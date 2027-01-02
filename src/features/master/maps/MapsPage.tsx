import { Map as MapIcon, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'

import { useMaps } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { useShowStore } from '@/app/store'
import { createWorldMap, type WorldMap } from '@/domain'
import { Button } from '@/shared/ui/Button'
import { Menu } from '@/shared/ui/Menu'

import { AssetThumb } from '../assets/AssetThumb'
import { mapPath } from '../shell/sections'
import { DeleteMapDialog } from './DeleteMapDialog'

function MapCard({ map }: { map: WorldMap }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const onAir = useShowStore((s) => s.show.map?.mapId === map.id)
  const [deleting, setDeleting] = useState(false)
  return (
    <li className="relative rounded-lg p-1.5 transition-colors hover:bg-raised/60">
      <Link
        to={mapPath(map.id)}
        className="flex flex-col gap-1.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
      >
        <span
          className={`relative flex aspect-4/3 items-center justify-center overflow-hidden rounded-md bg-well ${
            onAir ? 'ring-3 ring-tally' : 'ring-1 ring-white/10'
          }`}
        >
          {map.picture ? (
            <AssetThumb assetId={map.picture.assetId} fit="cover" />
          ) : (
            <MapIcon className="h-7 w-7 text-dim" aria-hidden="true" />
          )}
          {onAir && (
            <span className="absolute top-1.5 left-1.5 rounded-sm bg-tally-tag px-1.5 py-0.5 text-xs font-bold tracking-wider text-on-signal">
              {t('stage.onAirTag')}
            </span>
          )}
        </span>
        <span className="flex min-w-0 flex-col px-0.5 pb-0.5">
          <span className="truncate font-medium text-ink">{map.name}</span>
          <span className="line-clamp-2 text-sm text-muted">
            {map.picture ? map.description : t('maps.noPicture')}
          </span>
        </span>
      </Link>
      <div className="absolute top-3 right-3">
        <Menu
          label={t('maps.actions', { name: map.name })}
          triggerClassName="inline-flex h-7 w-7 items-center justify-center rounded-md bg-scrim/80 text-scrim-ink transition-colors hover:bg-raised hover:text-ink-strong focus-visible:outline-2 focus-visible:outline-focus aria-expanded:bg-raised"
          items={[
            { label: t('maps.edit'), onSelect: () => void navigate(mapPath(map.id)) },
            { label: t('maps.delete'), danger: true, onSelect: () => setDeleting(true) },
          ]}
        />
      </div>
      {deleting && <DeleteMapDialog map={map} onClose={() => setDeleting(false)} />}
    </li>
  )
}

/** Every map of the world. */
export function MapsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const maps = useMaps()
  const [busy, setBusy] = useState(false)
  const create = async () => {
    setBusy(true)
    const { id } = await library.addMap(createWorldMap(t('maps.new')))
    void navigate(`${mapPath(id)}?new=1`)
  }
  if (!maps) return null
  return (
    <section
      aria-labelledby="maps-title"
      className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-12"
    >
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2
            id="maps-title"
            className="font-heading text-3xl font-bold tracking-wide text-ink-strong"
          >
            {t('master.nav.maps')}
          </h2>
          <p className="max-w-prose text-sm text-muted">{t('maps.intro')}</p>
        </div>
        <Button variant="primary" disabled={busy} onClick={() => void create()}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('maps.new')}
        </Button>
      </header>
      {maps.length === 0 ? (
        <p className="max-w-prose rounded-lg border border-dashed border-edge px-5 py-8 text-sm text-soft">
          {t('maps.empty')}
        </p>
      ) : (
        <ul
          aria-label={t('master.nav.maps')}
          className="-m-1.5 grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3"
        >
          {maps.map((map) => (
            <MapCard key={map.id} map={map} />
          ))}
        </ul>
      )}
    </section>
  )
}
