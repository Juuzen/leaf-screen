// SPIKE. The whole path with real processes: Electron (hidden, its own data) and Chrome as a
// phone, on an origin that is not secure, like the GM's address on the network. The door is on
// the loopback only. Build first: `npx vite build --mode electron && npm run electron:compile`.
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'

import electronPath from 'electron'
import { WebSocket } from 'ws'

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const say = (line) => process.stdout.write(`${line}\n`)
const NAME = 'leaf.test'
const data = mkdtempSync(path.join(tmpdir(), 'companion-e2e-'))
const shots = process.argv[2] ?? data
const started = []
const results = []
const ok = (what, pass, detail = '') => {
  results.push(pass)
  say(`${pass ? 'OK ' : 'NO '} ${what}${detail === '' ? '' : ` (${detail})`}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(what, check, ms = 10_000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const value = await check().catch(() => null)
    if (value) return value
    await sleep(20)
  }
  throw new Error(`Timed out: ${what}`)
}

async function attach(port, match) {
  const target = await until(`a page ${match} on ${port}`, async () => {
    const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
    return list.find((t) => t.type === 'page' && t.url.includes(match))
  })
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => ws.on('open', resolve).on('error', reject))
  let n = 0
  const waiting = new Map()
  ws.on('message', (raw) => {
    const m = JSON.parse(String(raw))
    waiting.get(m.id)?.(m)
    waiting.delete(m.id)
  })
  const call = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++n
      waiting.set(id, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)))
      ws.send(JSON.stringify({ id, method, params }))
    })
  const run = async (expression) => {
    const r = await call('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'failed')
    return r.result.value
  }
  const click = (text, scope = 'document') =>
    until(`the button "${text}"`, () =>
      run(`(() => { const b = [...${scope}.querySelectorAll('button')].find(
        (x) => x.textContent.trim().startsWith(${JSON.stringify(text)}) && !x.disabled)
        if (!b) return false; b.click(); return true })()`),
    )
  const sees = (text, ms) =>
    until(
      `the text "${text}"`,
      () => run(`document.body.innerText.includes(${JSON.stringify(text)})`),
      ms,
    )
  const shot = async (name) => {
    const { data: png } = await call('Page.captureScreenshot', { format: 'png' })
    writeFileSync(path.join(shots, `${name}.png`), Buffer.from(png, 'base64'))
  }
  return { call, run, click, sees, shot }
}

async function main() {
  started.push(
    spawn(
      String(electronPath),
      ['.', `--user-data-dir=${data}/electron`, '--remote-debugging-port=9333'],
      {
        env: { ...process.env, LEAF_COMPANION_TEST_NAME: NAME },
        stdio: 'ignore',
      },
    ),
  )
  let master = await attach(9333, 'index.html')
  await master.click('Telefoni').catch(async (error) => {
    say(
      await master.run(
        'location.href + " " + typeof window.leafScreen?.companion + " " + document.body.innerText.slice(0, 600)',
      ),
    )
    throw error
  })
  await master.click('Aggiungi personaggi di prova')
  await master.sees('Aggiunti tre personaggi')
  await master.click('Apri la stanza')
  const roomUrl = await until('the room address', () =>
    master.run(`document.querySelector('[data-testid=room-url]')?.textContent`),
  )
  const code = roomUrl.split('#k=')[1]

  // An encounter under way, as the Master saves it.
  await master.run(`(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('leaf-screen-library'); q.onsuccess = () => r(q.result) })
    const units = await new Promise((r) => { const q = db.transaction('units').objectStore('units').getAll(); q.onsuccess = () => r(q.result) })
    db.close()
    const u = units.find((x) => x.name === 'Asteria')
    const base = { statuses: [], spriteAssetId: null, portraitAssetId: null, flipSprite: false, placement: null, depth: null, revealStats: false }
    const combatants = [
      { ...base, id: 'h', name: u.name, side: 'ally', unitId: u.id, maxHp: u.maxHp, hp: u.hp, maxMp: u.maxMp, mp: u.mp },
      { ...base, id: 'g1', name: 'Goblin 1', side: 'enemy', unitId: null, maxHp: 60, hp: 60, maxMp: 0, mp: 0 },
      { ...base, id: 'g2', name: 'Goblin 2', side: 'enemy', unitId: null, maxHp: 60, hp: 60, maxMp: 0, mp: 0 },
    ]
    const battle = { encounterId: null, name: 'Prova', phase: 'active', backgroundAssetId: null, combatants,
      presentation: { enemyPanel: { mode: 'auto', visible: false, autoHideSeconds: 6 }, revealAllEnemyStats: false,
        audio: { masterVolume: 100, musicVolume: 70, ambientVolume: 70, sfxVolume: 80, muted: true } },
      audio: { music: [], defaultMusicId: null, ambient: [] }, fadeSeconds: null, outcome: null,
      outcomeSeconds: 10, closesAt: null }
    localStorage.setItem('leaf-screen.battle', JSON.stringify({ state: { battle }, version: 15 }))
    const show = { mode: 'battle', cue: 1, fadeSeconds: 0, live: null, textVisibility: {}, quickText: null,
      blackout: { on: false, withAudio: false }, transition: null, effects: [], effectsFadeSeconds: 2,
      audio: { intro: null, music: null, ambient: [], runs: 0 } }
    localStorage.setItem('leaf-screen.show', JSON.stringify({ state: { show }, version: 5 }))
    location.hash = '#/master/battle'; setTimeout(() => location.reload(), 50)
  })()`)
  await sleep(300)
  await master.sees('Goblin 2')

  started.push(
    spawn(
      CHROME,
      [
        '--headless=new',
        '--remote-debugging-port=9334',
        `--user-data-dir=${data}/phone`,
        `--host-resolver-rules=MAP ${NAME} 127.0.0.1`,
        '--window-size=390,844',
        `http://${NAME}:47800/#k=${code}`,
      ],
      { stdio: 'ignore' },
    ),
  )
  const phone = await attach(9334, NAME)
  await phone.call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  })
  await phone.sees('Chi sei?')
  const limits =
    await phone.run(`JSON.stringify({ sicuro: isSecureContext, randomUUID: typeof crypto.randomUUID,
    serviceWorker: 'serviceWorker' in navigator, wakeLock: 'wakeLock' in navigator })`)
  ok('The page works where HTTP limits it', JSON.parse(limits).sicuro === false, limits)
  const weight = await phone.run(
    `performance.getEntriesByType('resource').reduce((n, r) => n + r.transferSize, 0)`,
  )
  ok('The page is light', weight < 1_000_000, `${Math.round(weight / 1024)} KB`)

  await phone.click('Asteria')
  await phone.sees('Abilità')
  await phone.shot('telefono-scheda')
  await master.click('Telefoni')
  ok('The Master sees who came in', await master.sees('collegato'))
  await master.shot('plancia-stanza')
  await master.run(
    `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`,
  )

  // The GM is composing something of their own: a proposal must not touch it.
  await master.run(`(() => { const i = document.querySelector('form input'); 
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'Trappola del GM');
    i.dispatchEvent(new Event('input', { bubbles: true })) })()`)

  await phone.click('Spada di prova')
  await phone.click('Goblin 1')
  await phone.click('Tira')
  await phone.sees('Invia al Master')
  await phone.shot('telefono-tiro')
  const roll = await phone.run(`document.querySelector('[data-testid=roll]').innerText`)
  if (!roll.includes('Fallimento critico')) {
    await phone.click('Mirto')
    ok(
      'A bond costs a Fabula Point',
      await until('two points', () =>
        phone.run(`document.querySelector('[data-testid=fabula]').innerText.endsWith('2')`),
      ),
    )
  }

  // From the tap on the phone to the card on the Master, on one clock.
  await master.run(`window.seen = new Promise((r) => { const o = new MutationObserver(() => {
    if ([...document.querySelectorAll('aside button')].some((b) => b.textContent.trim() === 'Approva')) { o.disconnect(); r(Date.now()) } })
    o.observe(document.body, { childList: true, subtree: true }) }); 0`)
  await phone.run(
    `window.tapped = 0; document.addEventListener('click', () => (window.tapped = Date.now()), true)`,
  )
  await phone.click('Invia al Master')
  const delay = (await master.run('window.seen')) - (await phone.run('window.tapped'))
  ok('The proposal shows on the Master within 200 ms', delay < 200, `${delay} ms`)
  await master.shot('plancia-proposta')

  if (await master.run(`!!document.querySelector('aside select')`))
    await master.run(`(() => { const s = document.querySelector('aside select'); 
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'resistant');
      s.dispatchEvent(new Event('change', { bubbles: true })) })()`)
  const expected = await master.run(
    `document.querySelector('aside [data-testid=result]').innerText`,
  )

  await master.run(`window.leafScreen.openDisplay(); 0`)
  const display = await attach(9333, '/display')
  await display.sees('Goblin 1')
  await display.run(`window.texts = []; new MutationObserver(() => document.querySelectorAll('[data-testid^=fx-]').forEach((e) => {
    const t = e.dataset.testid + ' ' + e.innerText; if (!window.texts.includes(t)) window.texts.push(t) }))
    .observe(document.body, { childList: true, subtree: true }); 0`)
  await master.click('Approva', `document.querySelector('aside')`)
  const texts = await until('the outcome on the Display', async () => {
    const list = await display.run('window.texts')
    return list.length > 0 && list
  })
  const amount = /\d+/.exec(expected)?.[0]
  ok(
    'The Display plays it',
    texts.some((t) => (amount ? t.includes(amount) : t.startsWith('fx-miss'))),
    `${expected} → ${texts.join(', ')}`,
  )
  await display.shot('display')
  ok('The phone knows it was approved', await phone.sees('Eseguita'))
  ok(
    'What the GM was composing is untouched',
    (await master.run(`document.querySelector('form input').value`)) === 'Trappola del GM',
  )

  // The link drops under the phone's feet.
  await phone.call('Network.enable')
  await phone.run(`window.offlineAt = 0; new MutationObserver(() => {
    const s = document.querySelector('[data-testid=link]').dataset.state
    if (s !== 'online') window.offlineAt ||= Date.now(); else if (window.offlineAt) window.backAt ||= Date.now() })
    .observe(document.body, { attributes: true, subtree: true, childList: true }); 0`)
  await master.run('location.reload()')
  await phone.run(
    `new Promise((r) => { const t = setInterval(() => { if (window.backAt) { clearInterval(t); r(1) } }, 20) })`,
  )
  const back = await phone.run('window.backAt - window.offlineAt')
  ok('After a reload of the Master the phone is back within 3 s', back < 3000, `${back} ms`)
  ok('It still has its character', await phone.sees('Asteria'))
  const trip = await until('the round trip', () =>
    phone.run(
      `/ritorno (\\d+) ms/.exec(document.querySelector('[data-testid=times]').innerText)?.[1]`,
    ),
  )
  ok(
    'Round trip through both processes, as the phone measures it',
    Number(trip) < 200,
    `${trip} ms`,
  )
}

let failed = false
try {
  await main()
} catch (error) {
  failed = true
  console.error(error)
} finally {
  for (const child of started) child.kill()
}
say(`Schermate: ${shots}`)
process.exit(failed || results.includes(false) ? 1 : 0)
