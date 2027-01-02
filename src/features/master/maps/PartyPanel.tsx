import { MapPin } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { useMaps, useWorldParty } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { PARTY_MARKERS } from '@/domain'
import { MarkerPicture } from '@/features/display'
import { Button } from '@/shared/ui/Button'
import { Popover } from '@/shared/ui/Popover'

import { CHOICE, CHOICE_OFF, CHOICE_ON } from './styles'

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
  const { marker, place } = world
  const here = place?.mapId === mapId
  const other = maps.find((map) => map.id === place?.mapId)
  return (
    <section
      aria-label={t('maps.party.title')}
      className="flex items-center gap-3 rounded-lg bg-panel/60 p-2.5 ring-1 ring-line"
    >
      <Popover
        label={t('maps.party.marker')}
        title={t('maps.party.changeMarker')}
        triggerClassName="control flex h-14 w-14 shrink-0 items-center justify-center bg-field ring-1 ring-edge hover:bg-raised focus-visible:outline-focus"
        trigger={<MarkerPicture marker={marker} className="h-12 w-12" />}
      >
        {(close) => (
          <div className="grid grid-cols-3 gap-2">
            {PARTY_MARKERS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === marker}
                onClick={() => {
                  void library.updateWorldParty({ marker: id })
                  close()
                }}
                className={`${CHOICE} flex flex-col items-center gap-1 py-2 text-sm ${
                  id === marker ? CHOICE_ON : CHOICE_OFF
                }`}
              >
                <MarkerPicture marker={id} className="h-16 w-16" />
                {t(`maps.party.markers.${id}`)}
              </button>
            ))}
          </div>
        )}
      </Popover>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p role="status" className="text-sm leading-tight font-semibold text-ink">
          {placing
            ? t('maps.party.pick')
            : here
              ? t('maps.party.here')
              : other
                ? t('maps.party.elsewhere', { name: other.name })
                : t('maps.party.nowhere')}
        </p>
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
      </div>
    </section>
  )
}
