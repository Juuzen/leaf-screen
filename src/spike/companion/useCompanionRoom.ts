import { useEffect } from 'react'
import { create } from 'zustand'

import { useUnits } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { desktopBridge } from '@/app/platform/desktop'
import { battleStore } from '@/app/store'

import { openRoom, type Room } from './room'

const CODE_KEY = 'leaf-screen.spike-companion-code'
/** No 0, O, 1, I: it may be read aloud. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function roomCode(): string {
  const saved = localStorage.getItem(CODE_KEY)
  if (saved && /^[A-Z2-9]{10}$/.test(saved)) return saved
  const code = Array.from(
    crypto.getRandomValues(new Uint8Array(10)),
    (b) => LETTERS[b % LETTERS.length],
  ).join('')
  localStorage.setItem(CODE_KEY, code)
  return code
}

type RoomState = {
  room: Room | null
  urls: string[]
  error: string | null
  wanted: boolean
  setWanted: (wanted: boolean) => void
}
export const useRoom = create<RoomState>()((set) => ({
  room: null,
  urls: [],
  error: null,
  wanted: sessionStorage.getItem(CODE_KEY) === 'open',
  setWanted(wanted) {
    if (wanted) sessionStorage.setItem(CODE_KEY, 'open')
    else sessionStorage.removeItem(CODE_KEY)
    set({ wanted })
  },
}))

/** A small copy of the portrait: the phone cannot reach the library. */
async function thumbnail(assetId: string): Promise<Uint8Array | null> {
  const blob = await library.getAssetBlob(assetId)
  if (!blob) return null
  const image = await createImageBitmap(blob)
  const side = 256 / Math.max(image.width, image.height)
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(image.width * side)),
    Math.max(1, Math.round(image.height * side)),
  )
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
  const small = await canvas.convertToBlob({ type: 'image/webp', quality: 0.8 })
  return new Uint8Array(await small.arrayBuffer())
}

/** Runs in the Master's shell, so the room stays open whichever section the GM is in. */
export function useCompanionRoom() {
  const wanted = useRoom((s) => s.wanted)
  const units = useUnits('party')
  const room = useRoom((s) => s.room)

  useEffect(() => {
    const phones = desktopBridge()?.companion
    if (!wanted || !phones) return
    const code = roomCode()
    const opened = openRoom({
      battleStore,
      storage: localStorage,
      transport: {
        send: (peerId, text) => void phones.send(peerId, text),
        subscribe: ({ onMessage, onClose }) =>
          phones.onEvent((e) => {
            if (e.type === 'message') onMessage(e.peerId, e.data)
            if (e.type === 'close') onClose(e.peerId)
          }),
      },
      async changeCharacter(unitId, change) {
        const unit = (await library.getUnits([unitId])).get(unitId)
        if (unit?.character) await library.saveUnit({ ...unit, character: change(unit.character) })
      },
    })
    let live = true
    phones.start(code).then(
      ({ port, addresses }) => {
        if (live)
          useRoom.setState({
            room: opened,
            error: null,
            urls: addresses.map((a) => `http://${a}:${port}/#k=${code}`),
          })
      },
      (error: unknown) => useRoom.setState({ error: String(error) }),
    )
    return () => {
      live = false
      opened.stop()
      useRoom.setState({ room: null, urls: [] })
      if (!useRoom.getState().wanted) void phones.stop()
    }
  }, [wanted])

  useEffect(() => {
    if (!room || !units) return
    room.setUnits(units)
    const phones = desktopBridge()?.companion
    for (const unit of units) {
      const assetId = unit.portraitAssetId ?? unit.spriteAssetId
      if (!assetId) continue
      void thumbnail(assetId)
        .then((data) => data && phones?.setImage(unit.id, data, 'image/webp'))
        .catch((error: unknown) => console.warn('No portrait for the phones', error))
    }
  }, [room, units])
}
