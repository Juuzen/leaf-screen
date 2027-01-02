import { Maximize2, Pencil, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useShowStore } from '@/app/store'
import type { WorldMap } from '@/domain'
import { Button } from '@/shared/ui/Button'

import { SendMapButton } from '../maps/SendMapButton'
import { mapPath } from '../shell/sections'
import {
  FollowToggle,
  MyLayers,
  PlayerLayers,
  StageMap,
  StageParty,
  TextSwitches,
} from './MapCommands'
import { sendMap } from './mapStage'
import { OnAirPanel } from './OnAirPanel'
import { TravelPanel } from './TravelPanel'

const TITLE = 'min-w-0 truncate font-display text-2xl font-bold tracking-wide text-ink-strong'

function EditButton({ map }: { map: WorldMap }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <Button size="sm" onClick={() => void navigate(mapPath(map.id))}>
      <Pencil className="h-4 w-4" aria-hidden="true" />
      {t('maps.edit')}
    </Button>
  )
}

/** The same map with every command of the Regia, over most of the window. */
function MapDialog({ map, onClose }: { map: WorldMap; onClose: () => void }) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const addRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
    // On the map, so arrows and + − move it at once.
    dialog.current?.querySelector<HTMLElement>('[role="application"]')?.focus()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={map.name}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      className="m-auto h-[80vh] max-h-none w-[80vw] max-w-none overflow-hidden rounded-xl bg-canvas text-ink ring-1 ring-edge backdrop:bg-black/70"
    >
      <div className="flex h-full flex-col gap-4 p-5">
        <header className="flex shrink-0 items-center gap-2">
          <h2 className={`mr-auto ${TITLE}`}>{map.name}</h2>
          <EditButton map={map} />
          <Button size="sm" onClick={() => dialog.current?.close()}>
            <X className="h-4 w-4" aria-hidden="true" />
            {t('maps.regia.close')}
          </Button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto lg:flex-row lg:overflow-visible">
          {/* As large as the height allows, in the shape of the players' screen. */}
          <div className="@container-[size] min-h-72 min-w-0 flex-1">
            <div
              className="mx-auto"
              style={{ width: 'min(100cqw, calc((100cqh - 2.75rem) * 16 / 9))' }}
            >
              <StageMap map={map} />
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-5 lg:w-80 lg:overflow-y-auto lg:p-1">
            <TravelPanel map={map} />
            <StageParty mapId={map.id} />
            <MyLayers />
            <PlayerLayers map={map} />
            <FollowToggle />
            <SendMapButton
              map={map}
              onSend={() => sendMap(map.id)}
              className="h-12 w-full text-base"
              iconClassName="h-5 w-5"
            />
            <OnAirPanel addRef={addRef} />
            <TextSwitches map={map} />
            {map.description && (
              <p className="text-sm whitespace-pre-line text-soft">{map.description}</p>
            )}
          </div>
        </div>
      </div>
    </dialog>
  )
}

/** The selected map, in place of the scenes of an area. */
export function MapPanel({ map }: { map: WorldMap }) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const travelling = useShowStore((s) => s.show.travel?.mapId === map.id)
  return (
    <section
      aria-labelledby="regia-map"
      className="-mx-1 flex min-h-0 min-w-0 flex-col gap-4 overflow-y-auto px-1 pb-1"
    >
      <header className="flex items-center gap-2">
        <h2 id="regia-map" className={`mr-auto ${TITLE}`}>
          {map.name}
        </h2>
        {map.picture && (
          <Button size="sm" onClick={() => setExpanded(true)}>
            <Maximize2 className="h-4 w-4" aria-hidden="true" />
            {t('maps.regia.expand')}
          </Button>
        )}
        <EditButton map={map} />
      </header>
      {map.picture ? (
        <>
          <div
            className="mx-auto w-full"
            // The commands of a journey are pressed at every step: the map leaves them room.
            style={
              travelling ? { maxWidth: 'max(24rem, calc((100dvh - 27rem) * 16 / 9))' } : undefined
            }
          >
            <StageMap map={map} />
          </div>
          <TravelPanel map={map} />
          <div className="grid grid-cols-2 items-start gap-6">
            <MyLayers />
            <div className="flex flex-col gap-4">
              <StageParty mapId={map.id} />
              <FollowToggle />
            </div>
          </div>
          <TextSwitches map={map} />
        </>
      ) : (
        <p className="max-w-prose rounded-lg border border-dashed border-edge px-5 py-8 text-sm text-soft">
          {t('maps.regia.empty')}
        </p>
      )}
      {map.description && (
        <p className="max-w-prose text-sm whitespace-pre-line text-soft">{map.description}</p>
      )}
      {expanded && map.picture && <MapDialog map={map} onClose={() => setExpanded(false)} />}
    </section>
  )
}
