import { ChevronLeft, ChevronRight, Search, Swords } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useAreas } from '@/app/library/hooks'
import { labelsInUse, sameLabel, type Area, type Encounter } from '@/domain'
import { Button } from '@/shared/ui/Button'

import { AssetThumb } from '../assets/AssetThumb'
import { SendEncounterButton } from '../scenes/SendEncounterButton'
import { scenePath } from '../shell/sections'
import { SceneMenu } from '../stage/SceneMenu'
import { filterEncounters, PAGE_SIZE, pageOf, useEncounterList } from './encounterList'

const HEAD = 'px-3 py-2 text-left text-xs font-semibold tracking-wider text-muted uppercase'

function Row({ encounter, areas }: { encounter: Encounter; areas: Area[] }) {
  const { t } = useTranslation()
  const area = areas.find((a) => a.id === encounter.areaId)
  return (
    <tr className="border-t border-line">
      <th scope="row" className="py-2.5 pr-3 text-left font-normal">
        <span className="flex items-center gap-3">
          <span className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-well ring-1 ring-white/10">
            {encounter.backgroundAssetId ? (
              <AssetThumb assetId={encounter.backgroundAssetId} fit="cover" />
            ) : (
              <Swords className="h-5 w-5 text-dim" aria-hidden="true" />
            )}
          </span>
          <Link
            to={scenePath(encounter.id)}
            title={encounter.name}
            className="line-clamp-2 min-w-0 font-display text-lg leading-snug font-semibold tracking-wide break-words text-ink-bright underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {encounter.name}
          </Link>
        </span>
      </th>
      <td className="px-3 py-2.5">
        {encounter.labels.length > 0 && (
          <ul className="flex flex-wrap gap-1">
            {encounter.labels.map((label) => (
              <li
                key={label}
                className="max-w-full truncate rounded-sm bg-raised px-1.5 py-0.5 text-xs text-soft"
              >
                {label}
              </li>
            ))}
          </ul>
        )}
      </td>
      <td className={`px-3 py-2.5 text-sm break-words ${area ? 'text-ink-soft' : 'text-muted'}`}>
        {area?.name ?? t('stage.areas.none')}
      </td>
      <td className="px-3 py-2.5 text-right text-sm text-ink-soft tabular-nums">
        {encounter.enemies.reduce((sum, enemy) => sum + enemy.count, 0)}
      </td>
      <td className="py-2.5 pl-3">
        <div className="flex items-center justify-end gap-2">
          <SendEncounterButton scene={encounter} variant="secondary" />
          <SceneMenu scene={encounter} areas={areas} />
        </div>
      </td>
    </tr>
  )
}

/** The encounters in pages, found by name and by labels. */
export function EncounterTable({ encounters }: { encounters: Encounter[] }) {
  const { t } = useTranslation()
  const searchId = useId()
  const areas = useAreas() ?? []
  const list = useEncounterList()
  const labels = labelsInUse(encounters)
  // A label no encounter has any more cannot be switched off: it no longer counts.
  const chosen = labels.filter((label) => list.labels.some((l) => sameLabel(l, label)))
  const found = filterEncounters(encounters, list.query, chosen)
  const { rows, page, pages } = pageOf(found, list.page)
  const goTo = (to: number) => useEncounterList.setState({ page: to })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-72 max-w-full">
          <label htmlFor={searchId} className="sr-only">
            {t('library.search')}
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            id={searchId}
            type="search"
            value={list.query}
            placeholder={t('library.search')}
            onChange={(e) => useEncounterList.setState({ query: e.target.value, page: 0 })}
            className="field h-10 w-full pr-3 pl-9"
          />
        </div>
        {labels.length > 0 && (
          <div
            role="group"
            aria-label={t('encounters.labels.filter')}
            className="flex min-w-0 flex-1 flex-wrap gap-1.5"
          >
            {labels.map((label) => {
              const on = chosen.includes(label)
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    useEncounterList.setState({
                      labels: on ? chosen.filter((l) => l !== label) : [...chosen, label],
                      page: 0,
                    })
                  }
                  className={`h-8 max-w-full truncate rounded-md px-3 text-sm ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                    on
                      ? 'bg-command/20 text-ink-strong ring-accent/70'
                      : 'text-soft ring-edge hover:bg-raised/70'
                  }`}
                >
                  {label}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-edge px-5 py-8">
          <p className="text-sm text-soft">{t('encounters.noMatch')}</p>
          <Button onClick={() => useEncounterList.setState({ query: '', labels: [], page: 0 })}>
            {t('encounters.clearFilters')}
          </Button>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table aria-labelledby="encounters-title" className="w-full min-w-3xl table-fixed">
              <thead>
                <tr>
                  <th scope="col" className={`${HEAD} pl-0`}>
                    {t('encounters.table.name')}
                  </th>
                  <th scope="col" className={`${HEAD} w-[20%]`}>
                    {t('encounters.table.labels')}
                  </th>
                  <th scope="col" className={`${HEAD} w-[15%]`}>
                    {t('encounters.table.area')}
                  </th>
                  <th scope="col" className={`${HEAD} w-20 text-right!`}>
                    {t('encounters.table.enemies')}
                  </th>
                  <th scope="col" className="w-52">
                    <span className="sr-only">{t('encounters.table.commands')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <Row key={e.id} encounter={e} areas={areas} />
                ))}
              </tbody>
            </table>
          </div>
          <nav
            aria-label={t('encounters.pages')}
            className="flex min-h-8 items-center justify-end gap-2 text-sm text-muted tabular-nums"
          >
            <p role="status">
              {t('encounters.range', {
                from: page * PAGE_SIZE + 1,
                to: page * PAGE_SIZE + rows.length,
                total: found.length,
              })}
            </p>
            {pages > 1 && (
              <>
                <Button
                  aria-label={t('encounters.previous')}
                  title={t('encounters.previous')}
                  disabled={page === 0}
                  onClick={() => goTo(page - 1)}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  aria-label={t('encounters.next')}
                  title={t('encounters.next')}
                  disabled={page === pages - 1}
                  onClick={() => goTo(page + 1)}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </>
            )}
          </nav>
        </>
      )}
    </div>
  )
}
