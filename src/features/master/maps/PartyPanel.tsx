import { MapPin } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { useMaps, useWorldParty } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { useShowStore } from '@/app/store'
import { Button } from '@/shared/ui/Button'

import { MarkerPicker } from './MarkerPicker'

type Props = {
  mapId: string
  /** The next click on the map puts the party there. */
  placing: boolean
  /** The same function at every render. */
  onPlacing: (placing: boolean) => void
}

/** Where the party is in the world, seen from one map, and the picture it has on all of them. */
export function PartyPanel({ mapId, placing, onPlacing }: Props) {
  const { t } = useTranslation()
  const world = useWorldParty()
  const maps = useMaps()
  // Until the journey ends, it is the journey that says where the party goes.
  const travelling = useShowStore((s) => s.show.travel !== null)

  useEffect(() => {
    if (!placing) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Before a dialog takes it for itself.
      e.preventDefault()
      e.stopPropagation()
      onPlacing(false)
    }
    document.addEventListener('keydown', onKeyDown, { capture: true })
    return () => {
      document.removeEventListener('keydown', onKeyDown, { capture: true })
      // Leaving the page, or closing the dialog, gives it up too.
      onPlacing(false)
    }
  }, [placing, onPlacing])

  if (!world || !maps) return null
  const { place } = world
  const here = place?.mapId === mapId
  const other = maps.find((map) => map.id === place?.mapId)
  return (
    <section
      aria-label={t('maps.party.title')}
      className="flex items-center gap-3 rounded-lg bg-panel/60 p-2.5 ring-1 ring-line"
    >
      <MarkerPicker />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p role="status" className="text-sm leading-tight font-semibold text-ink">
          {travelling
            ? t('travel.away')
            : placing
              ? t('maps.party.pick')
              : here
                ? t('maps.party.here')
                : other
                  ? t('maps.party.elsewhere', { name: other.name })
                  : t('maps.party.nowhere')}
        </p>
        {!travelling && (
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" onClick={() => onPlacing(!placing)}>
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {t(placing ? 'maps.party.cancel' : here ? 'maps.party.move' : 'maps.party.place')}
            </Button>
            {here && !placing && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void library.updateWorldParty({ place: null })}
              >
                {t('maps.party.remove')}
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
