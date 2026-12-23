// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir, type networkInterfaces } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'

import {
  lanAddresses,
  startCompanionServer,
  type CompanionEvent,
  type CompanionServer,
} from './companionServer.js'

const CODE = 'QWERTY2345'

describe('the companion server', () => {
  let root: string
  let server: CompanionServer
  let events: CompanionEvent[]
  let open: WebSocket[]

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'companion-'))
    await mkdir(path.join(root, 'assets'))
    await writeFile(path.join(root, 'companion.html'), '<p>phone</p>')
    await writeFile(path.join(root, 'index.html'), '<p>master</p>')
    await writeFile(path.join(root, 'assets', 'a.js'), '1')
    events = []
    open = []
    server = await startCompanionServer({
      root,
      code: CODE,
      port: 0,
      host: '127.0.0.1',
      onEvent: (e) => events.push(e),
    })
  })
  afterEach(async () => {
    open.forEach((ws) => ws.terminate())
    await server.close()
    await rm(root, { recursive: true })
  })

  const get = (url: string, host = `127.0.0.1:${server.port}`, method = 'GET') =>
    new Promise<{ status: number; body: string }>((resolve, reject) => {
      const r = request(
        { host: '127.0.0.1', port: server.port, path: url, method, headers: { host } },
        (response) => {
          let body = ''
          response.on('data', (d) => (body += String(d)))
          response.on('end', () => resolve({ status: response.statusCode ?? 0, body }))
        },
      )
      r.on('error', reject)
      r.end()
    })
  const join = (code = CODE, origin = `http://127.0.0.1:${server.port}`) =>
    new Promise<WebSocket | null>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws?k=${code}`, { origin })
      open.push(ws)
      ws.on('open', () => resolve(ws))
      ws.on('error', () => resolve(null))
    })

  it('serves the phone page and its files, nothing else', async () => {
    expect(await get('/')).toEqual({ status: 200, body: '<p>phone</p>' })
    expect((await get('/assets/a.js')).status).toBe(200)
    expect((await get('/index.html')).status).toBe(404)
    expect((await get('/assets/..%2f..%2fsecret')).status).toBe(404)
    expect((await get('/', undefined, 'POST')).status).toBe(403)
  })

  it('answers only to its address', async () => {
    expect((await get('/', `evil.example:${server.port}`)).status).toBe(403)
  })

  it('lets in only who has the code, from its own page', async () => {
    expect(await join('WRONG')).toBeNull()
    expect(await join(CODE, 'http://evil.example')).toBeNull()
    expect(await join()).not.toBeNull()
  })

  it('shows pictures only with the code', async () => {
    server.setImage('u1', new Uint8Array([1]), 'image/webp')
    expect((await get('/img/u1')).status).toBe(404)
    expect((await get(`/img/u1?k=${CODE}`)).status).toBe(200)
  })

  it('carries messages both ways, each phone its own', async () => {
    const [a, b] = [await join(), await join()]
    const heard: string[] = []
    a?.on('message', (d) => heard.push(`a:${String(d)}`))
    b?.on('message', (d) => heard.push(`b:${String(d)}`))
    a?.send('ciao')
    await vi.waitFor(() => expect(events.at(-1)).toMatchObject({ type: 'message', data: 'ciao' }))
    server.send(events.at(-1)!.peerId, 'risposta')
    await vi.waitFor(() => expect(heard).toEqual(['a:risposta']))
  })

  it('shows out who sends too much, or too big', async () => {
    const flood = await join()
    const closed = new Promise((resolve) => flood?.on('close', resolve))
    for (let i = 0; i < 40; i++) flood?.send('x')
    expect(await closed).toBe(1008)
    const big = await join()
    const tooBig = new Promise((resolve) => big?.on('close', resolve))
    big?.send('x'.repeat(9000))
    expect(await tooBig).toBe(1009)
  })
})

describe('the address for the phones', () => {
  const v4 = (address: string, internal = false) =>
    [{ family: 'IPv4', address, internal }] as unknown as ReturnType<
      typeof networkInterfaces
    >[string]

  it('puts the home network before virtual adapters', () => {
    expect(
      lanAddresses({
        'vEthernet (WSL)': v4('172.20.0.1'),
        'VirtualBox Host-Only': v4('192.168.56.1'),
        'Wi-Fi': v4('192.168.1.4'),
        'Loopback Pseudo-Interface 1': v4('127.0.0.1', true),
      }),
    ).toEqual(['192.168.1.4', '192.168.56.1', '172.20.0.1'])
  })
})
