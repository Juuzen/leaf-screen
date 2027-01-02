import { Map as MapIcon } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useShowStore } from '@/app/store'
import type { WorldMap } from '@/domain'

import { AssetThumb } from '../assets/AssetThumb'
import { sectionPath } from '../shell/sections'
import { selectMap } from './mapStage'

/** The maps of the world, which belong to no area: opened over whatever scene is on air. */
export function MapColumn({ maps, selectedId }: { maps: WorldMap[]; selectedId: string | null }) {
  const { t } = useTranslation()
  const headingId = useId()
  const openId = useShowStore((s) => s.show.map?.mapId ?? null)
  return (
    <nav aria-labelledby={headingId} className="flex min-h-0 flex-col gap-2">
      <div className="flex items-center justify-between pl-1.5">
        <h2 id={headingId} className="text-xs font-semibold tracking-wider text-muted uppercase">
          {t('maps.regia.title')}
        </h2>
        <Link
          to={sectionPath('maps')}
          className="control inline-flex h-8 items-center px-2.5 text-sm font-medium text-soft hover:bg-raised hover:text-ink-strong focus-visible:outline-muted"
        >
          {t('maps.regia.manage')}
        </Link>
      </div>
      {maps.length > 0 && (
        <ul className="-mx-1 flex min-h-0 flex-col gap-1 overflow-y-auto px-1 py-1">
          {maps.map((map) => (
            <li
              key={map.id}
              className={`relative rounded-md transition-colors ${
                map.id === selectedId ? 'bg-command/20 ring-1 ring-accent/70' : 'hover:bg-raised/60'
              }`}
            >
              <button
                type="button"
                aria-current={map.id === selectedId || undefined}
                onClick={() => selectMap(map.id)}
                className="flex w-full items-center gap-2.5 rounded-md py-1.5 pr-6 pl-1.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
              >
                <span className="flex h-8 w-13 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-raised ring-1 ring-white/10">
                  {map.picture ? (
                    <AssetThumb assetId={map.picture.assetId} fit="cover" />
                  ) : (
                    <MapIcon className="h-4 w-4 text-faint" aria-hidden="true" />
                  )}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold text-ink">{map.name}</span>
                  <span className="truncate text-xs text-muted">
                    {t(map.picture ? 'maps.regia.kind' : 'maps.noPicture')}
                  </span>
                </span>
                {map.id === openId && (
                  <>
                    <span className="sr-only">{t('stage.onAir.title')}</span>
                    <span
                      aria-hidden="true"
                      className="absolute top-1/2 right-3 h-2 w-2 -translate-y-1/2 rounded-full bg-tally"
                    />
                  </>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </nav>
  )
}
