import {
  COMPANION_VERSION,
  parseMasterMessage,
  type Notice,
  type PhoneRequest,
  type View,
} from '../protocol'

export type LinkState = 'connecting' | 'online' | 'offline'
type Handlers = {
  onView: (view: View) => void
  onNotice: (code: Notice) => void
  onState: (state: LinkState) => void
  /** Round trip to the Master and back, in ms. */
  onRoundTrip: (ms: number) => void
  /** From the phone waking up (or losing the link) to a fresh view, in ms. */
  onReturn: (ms: number) => void
}

const RETRY_MS = [200, 500, 1000, 2000]
const PING_MS = 4_000
/** A phone that slept may believe its socket is alive: no answer in this time, start again. */
const ANSWER_MS = 1_000

/** Keeps the phone in the room: comes back by itself after a sleep, a drop, a Master restart. */
export function openLink(url: string, token: string, h: Handlers) {
  let socket: WebSocket | null = null
  let attempt = 0
  let retry: ReturnType<typeof setTimeout> | undefined
  let doubt: ReturnType<typeof setTimeout> | undefined
  let lostAt: number | null = null

  const post = (message: PhoneRequest) => {
    if (socket?.readyState !== WebSocket.OPEN) return false
    socket.send(JSON.stringify({ v: COMPANION_VERSION, ...message }))
    return true
  }

  function connect() {
    clearTimeout(retry)
    clearTimeout(doubt)
    if (socket) {
      socket.onclose = null
      socket.onmessage = null
      socket.close()
    }
    h.onState('connecting')
    const ws = new WebSocket(url)
    socket = ws
    ws.onopen = () => {
      attempt = 0
      post({ type: 'HELLO', token })
    }
    ws.onmessage = (event) => {
      const m = parseMasterMessage(String(event.data))
      if (!m) return
      clearTimeout(doubt)
      if (m.type === 'PONG') return h.onRoundTrip(performance.now() - m.at)
      if (m.type === 'NOTICE') return h.onNotice(m.code)
      h.onState('online')
      if (lostAt !== null) h.onReturn(performance.now() - lostAt)
      lostAt = null
      h.onView(m)
    }
    ws.onclose = () => {
      lostAt ??= performance.now()
      h.onState('offline')
      retry = setTimeout(connect, RETRY_MS[Math.min(attempt++, RETRY_MS.length - 1)])
    }
  }

  const ping = () => {
    if (!post({ type: 'PING', at: performance.now() })) return
    clearTimeout(doubt)
    doubt = setTimeout(connect, ANSWER_MS)
  }
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return
    lostAt = performance.now()
    if (socket?.readyState !== WebSocket.OPEN) return connect()
    // Still open, or so it seems: a HELLO brings a view, or its silence says the truth.
    post({ type: 'HELLO', token })
    clearTimeout(doubt)
    doubt = setTimeout(connect, ANSWER_MS)
  }

  document.addEventListener('visibilitychange', onVisible)
  const beat = setInterval(ping, PING_MS)
  connect()

  return {
    post,
    close() {
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(beat)
      clearTimeout(retry)
      clearTimeout(doubt)
      if (socket) socket.onclose = null
      socket?.close()
    },
  }
}

/** crypto.randomUUID does not exist here: a page over plain HTTP is not a secure context. */
export function randomId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
