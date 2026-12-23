import { Smartphone } from 'lucide-react'
import { useState } from 'react'
import { renderSVG } from 'uqr'
import { useStore } from 'zustand'

import { useUnits } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { desktopBridge } from '@/app/platform/desktop'
import { Button } from '@/shared/ui/Button'
import { Popover } from '@/shared/ui/Popover'

import { importFultimator } from './importFultimator'
import type { Room } from './room'
import { sampleUnits } from './samples'
import { useRoom } from './useCompanionRoom'

/** SPIKE: Italian only. Opens the room, shows the QR code and who plays whom. */
export function CompanionPanel() {
  const { room, urls, error, wanted, setWanted } = useRoom()
  if (!desktopBridge()?.companion) return null
  return (
    <Popover
      label="Telefoni dei giocatori"
      trigger={
        <>
          <Smartphone className="h-4 w-4" aria-hidden="true" />
          Telefoni
        </>
      }
      align="start"
      panelClassName="w-96"
    >
      <div className="flex flex-col gap-4 text-sm">
        <Button onClick={() => setWanted(!wanted)}>
          {wanted ? 'Chiudi la stanza' : 'Apri la stanza'}
        </Button>
        {error && <p role="alert">{error}</p>}
        {wanted && urls.length > 0 && <Address urls={urls} />}
        {room && <Players room={room} />}
        <Import />
      </div>
    </Popover>
  )
}

function Address({ urls }: { urls: string[] }) {
  const [index, setIndex] = useState(0)
  const url = urls[index] ?? urls[0] ?? ''
  return (
    <div className="flex flex-col gap-2">
      <img
        alt="Codice QR per entrare nella stanza"
        className="w-56 self-center rounded bg-white p-2"
        src={`data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(url))}`}
      />
      <code data-testid="room-url" className="break-all">
        {url}
      </code>
      {urls.length > 1 && (
        <Button size="sm" onClick={() => setIndex((i) => (i + 1) % urls.length)}>
          Il telefono non si collega? Prova un altro indirizzo ({index + 1} di {urls.length})
        </Button>
      )}
    </div>
  )
}

function Players({ room }: { room: Room }) {
  const claims = useStore(room.store, (s) => s.claims)
  const connected = useStore(room.store, (s) => s.connected)
  const units = useUnits('party') ?? []
  return (
    <ul className="flex flex-col gap-1">
      {units.map((u) => {
        const taken = Object.values(claims).includes(u.id)
        return (
          <li key={u.id} className="flex items-center justify-between gap-2">
            <span>
              {u.name}
              <span className="ml-2 text-muted">
                {connected.includes(u.id) ? 'collegato' : taken ? 'scollegato' : 'libero'}
              </span>
            </span>
            {taken && (
              <Button size="sm" variant="ghost" onClick={() => room.release(u.id)}>
                Libera
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function Import() {
  const [result, setResult] = useState<string | null>(null)
  const read = async (file: File) => {
    try {
      const { unit, unread } = importFultimator(JSON.parse(await file.text()))
      await library.saveUnit(unit)
      setResult(
        `${unit.name}: ${unit.abilities.length} abilità pronte` +
          (unread.length ? `. Riportati come testo: ${unread.join(', ')}` : ''),
      )
    } catch (error) {
      setResult(`Non è un personaggio di Fultimator: ${String(error)}`)
    }
  }
  return (
    <div className="flex flex-col gap-2 border-t border-edge pt-3">
      <label>
        Importa un personaggio di Fultimator (.json)
        <input
          type="file"
          accept=".json,application/json"
          className="mt-1 block w-full"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void read(file)
          }}
        />
      </label>
      <Button
        size="sm"
        onClick={() =>
          void Promise.all(sampleUnits().map((u) => library.saveUnit(u))).then(() =>
            setResult('Aggiunti tre personaggi di prova.'),
          )
        }
      >
        Aggiungi personaggi di prova
      </Button>
      {result && <p role="status">{result}</p>}
    </div>
  )
}
