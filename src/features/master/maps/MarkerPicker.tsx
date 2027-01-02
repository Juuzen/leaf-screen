import { useTranslation } from 'react-i18next'

import { useWorldParty } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { PARTY_MARKERS } from '@/domain'
import { MarkerPicture } from '@/features/display'
import { Popover } from '@/shared/ui/Popover'

import { CHOICE, CHOICE_OFF, CHOICE_ON } from './styles'

/** What the party looks like on the maps. It can change on the way too: there may be a ship. */
export function MarkerPicker({ small = false }: { small?: boolean }) {
  const { t } = useTranslation()
  const marker = useWorldParty()?.marker
  if (!marker) return null
  return (
    <Popover
      label={t('maps.party.marker')}
      title={t('maps.party.changeMarker')}
      triggerClassName={`control flex shrink-0 items-center justify-center bg-field ring-1 ring-edge hover:bg-raised focus-visible:outline-focus ${
        small ? 'h-10 w-10' : 'h-14 w-14'
      }`}
      trigger={<MarkerPicture marker={marker} className={small ? 'h-9 w-9' : 'h-12 w-12'} />}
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
  )
}
