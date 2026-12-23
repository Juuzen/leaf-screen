import { randomUUID, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { isIP } from 'node:net'
import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os'

import { WebSocketServer, type WebSocket } from 'ws'

import { APP_ORIGIN, mimeTypeOf, resolveAppFile } from './appProtocol.js'

/**
 * SPIKE. The phones' door: serves their page and passes messages between them and the Master.
 * It knows no rule and reads no message. Open only while the GM keeps the room open.
 */
export const COMPANION_PORT = 47800
const MAX_MESSAGE_BYTES = 8 * 1024
const MAX_PEERS = 16
const MAX_MESSAGES_PER_SECOND = 30
const PING_MS = 5_000

const PAGE_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  // Older Safari does not count ws: as 'self'.
  "connect-src 'self' ws:",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ')

const VIRTUAL =
  /vethernet|virtualbox|vmware|vmnet|wsl|hyper-v|docker|tailscale|zerotier|vpn|loopback/i

/** This computer's addresses on local networks, the likeliest for a phone first. */
export function lanAddresses(
  interfaces: NodeJS.Dict<NetworkInterfaceInfo[]> = networkInterfaces(),
): string[] {
  const rank = (name: string, address: string) =>
    (VIRTUAL.test(name) ? 4 : 0) + (address.startsWith('192.168.') ? 0 : 1)
  return Object.entries(interfaces)
    .flatMap(([name, list = []]) =>
      list
        .filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
        .map((i) => ({ address: i.address, rank: rank(name, i.address) })),
    )
    .sort((a, b) => a.rank - b.rank)
    .map((i) => i.address)
}

const sameCode = (a: string, b: string) => {
  const [x, y] = [Buffer.from(a), Buffer.from(b)]
  return x.length === y.length && timingSafeEqual(x, y)
}

export type CompanionEvent =
  { type: 'open' | 'close'; peerId: string } | { type: 'message'; peerId: string; data: string }

type Options = {
  /** The built pages. */
  root: string
  /** The room's code: whoever has it may come in. */
  code: string
  onEvent: (event: CompanionEvent) => void
  port?: number
  host?: string
  /** Names accepted besides plain addresses (tests). */
  names?: readonly string[]
}

export type CompanionServer = {
  port: number
  send: (peerId: string, data: string) => void
  setImage: (id: string, data: Uint8Array, mime: string) => void
  /** Everyone out; phones come back by themselves and say who they are. */
  dropAll: () => void
  close: () => Promise<void>
}

export async function startCompanionServer({
  root,
  code,
  onEvent,
  port = COMPANION_PORT,
  host = '0.0.0.0',
  names = [],
}: Options): Promise<CompanionServer> {
  const peers = new Map<string, WebSocket>()
  const images = new Map<string, { data: Uint8Array; mime: string }>()

  /** Only by address: a site cannot reach us through a name of its own (DNS rebinding). */
  const knownHost = (request: IncomingMessage) => {
    const name = (request.headers.host ?? '').replace(/:\d+$/, '')
    return isIP(name) === 4 || names.includes(name)
  }

  const refuse = (response: ServerResponse, status: number) => {
    response.writeHead(status).end()
  }

  async function serve(request: IncomingMessage, response: ServerResponse) {
    if (request.method !== 'GET' || !knownHost(request)) return refuse(response, 403)
    const url = new URL(request.url ?? '/', 'http://room')
    if (url.pathname.startsWith('/img/')) {
      const image = images.get(url.pathname.slice('/img/'.length))
      if (!image || !sameCode(url.searchParams.get('k') ?? '', code)) return refuse(response, 404)
      response.writeHead(200, {
        'content-type': image.mime,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      })
      return response.end(image.data)
    }
    const page = url.pathname === '/'
    if (!page && !url.pathname.startsWith('/assets/')) return refuse(response, 404)
    const file = resolveAppFile(root, `${APP_ORIGIN}${page ? '/companion.html' : url.pathname}`)
    if (!file) return refuse(response, 404)
    try {
      const body = await readFile(file)
      response.writeHead(200, {
        'content-type': mimeTypeOf(file),
        'content-security-policy': PAGE_POLICY,
        'referrer-policy': 'no-referrer',
        'x-content-type-options': 'nosniff',
        'cache-control': page ? 'no-cache' : 'public, max-age=31536000, immutable',
      })
      response.end(body)
    } catch {
      refuse(response, 404)
    }
  }

  const http = createServer((request, response) => void serve(request, response))
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES })

  http.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url ?? '/', 'http://room')
    const allowed =
      url.pathname === '/ws' &&
      knownHost(request) &&
      request.headers.origin === `http://${request.headers.host}` &&
      sameCode(url.searchParams.get('k') ?? '', code) &&
      peers.size < MAX_PEERS
    if (!allowed) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    sockets.handleUpgrade(request, socket, head, (ws) => welcome(ws))
  })

  function welcome(ws: WebSocket) {
    const peerId = randomUUID()
    let alive = true
    let recent = 0
    peers.set(peerId, ws)
    onEvent({ type: 'open', peerId })

    const beat = setInterval(() => {
      if (!alive) return ws.terminate()
      alive = false
      ws.ping()
    }, PING_MS)
    const calm = setInterval(() => (recent = 0), 1_000)
    ws.on('pong', () => (alive = true))
    ws.on('message', (data, binary) => {
      if (binary || ++recent > MAX_MESSAGES_PER_SECOND) return ws.close(1008)
      onEvent({ type: 'message', peerId, data: String(data) })
    })
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      clearInterval(beat)
      clearInterval(calm)
      peers.delete(peerId)
      onEvent({ type: 'close', peerId })
    })
  }

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject)
    http.listen(port, host, () => {
      http.off('error', reject)
      resolve()
    })
  })
  const address = http.address()

  return {
    port: typeof address === 'object' && address ? address.port : port,
    send: (peerId, data) => peers.get(peerId)?.send(data),
    setImage: (id, data, mime) => images.set(id, { data, mime }),
    dropAll: () => peers.forEach((ws) => ws.close(1012)),
    close: () =>
      new Promise((resolve) => {
        peers.forEach((ws) => ws.terminate())
        http.close(() => resolve())
        http.closeAllConnections()
      }),
  }
}
