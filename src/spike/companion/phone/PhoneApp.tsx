import { useEffect, useRef, useState } from 'react'

import {
  highRoll,
  isCritical,
  isFumble,
  rollTotal,
  type Ability,
  type Attribute,
  type Roll,
  type StatusId,
} from '@/domain'

import type { Notice, PhoneRequest, PlayerSheet, Proposal, View } from '../protocol'
import { openLink, randomId, type LinkState } from './link'

/** SPIKE: Italian only, on purpose. The real one goes through i18n. */
const SHORT: Record<Attribute, string> = {
  dexterity: 'DES',
  insight: 'INT',
  might: 'VIG',
  willpower: 'VOL',
}
const STATUS: Record<StatusId, string> = {
  slow: 'Lento',
  dazed: 'Confuso',
  weak: 'Debole',
  shaken: 'Scosso',
  enraged: 'Furente',
  poisoned: 'Avvelenato',
}
const NOTICE: Record<Notice, string> = {
  taken: 'Questo personaggio è già in mano a un altro giocatore.',
  notYours: 'Prima scegli un personaggio.',
  notNow: 'Adesso non puoi farlo.',
  busy: 'Hai già un tiro da decidere.',
  badTargets: 'Controlla i bersagli.',
  notEnough: 'Non hai abbastanza PM o PI.',
  noFabula: 'Non hai Punti Fabula.',
  cannotInvoke: 'Non puoi invocarlo su questo tiro.',
}
const STATE: Record<Proposal['status'], string> = {
  rolled: 'Da inviare',
  pending: 'In attesa del Master',
  approved: 'Eseguita',
  rejected: 'Rifiutata dal Master',
}
const TOKEN_KEY = 'leaf-screen.companion-token'

function tokenOf(): string {
  const saved = localStorage.getItem(TOKEN_KEY)
  if (saved) return saved
  const token = randomId()
  localStorage.setItem(TOKEN_KEY, token)
  return token
}

const BUTTON =
  'min-h-12 rounded-lg px-4 font-semibold transition-colors disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-indigo-300'
const PRIMARY = `${BUTTON} bg-indigo-500 text-white active:bg-indigo-600`
const SECONDARY = `${BUTTON} bg-slate-800 text-slate-100 ring-1 ring-slate-600 active:bg-slate-700`

export function PhoneApp() {
  const [code] = useState(() => new URLSearchParams(location.hash.slice(1)).get('k') ?? '')
  const [view, setView] = useState<View | null>(null)
  const [state, setState] = useState<LinkState>('connecting')
  const [notice, setNotice] = useState<string | null>(null)
  const [times, setTimes] = useState<{ trip?: number; back?: number }>({})
  const link = useRef<ReturnType<typeof openLink> | null>(null)

  useEffect(() => {
    if (!code) return
    const opened = openLink(`ws://${location.host}/ws?k=${encodeURIComponent(code)}`, tokenOf(), {
      onView: setView,
      onNotice: (c) => setNotice(NOTICE[c]),
      onState: setState,
      onRoundTrip: (trip) => setTimes((t) => ({ ...t, trip })),
      onReturn: (back) => setTimes((t) => ({ ...t, back })),
    })
    link.current = opened
    return () => opened.close()
  }, [code])

  const say = (m: PhoneRequest) => {
    setNotice(null)
    if (!link.current?.post(m)) setNotice('Non sei collegato: riprova tra un attimo.')
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col gap-4 bg-slate-950 p-4 pb-8 text-slate-100">
      <header className="flex items-center justify-between gap-3 text-sm">
        <span
          role="status"
          data-testid="link"
          data-state={state}
          className={state === 'online' ? 'text-emerald-300' : 'text-amber-300'}
        >
          {state === 'online' ? 'Collegato' : 'Mi ricollego…'}
        </span>
        {/* For the test on real phones: what the study has to measure. */}
        <span data-testid="times" className="text-slate-400 tabular-nums">
          {times.trip !== undefined && `andata e ritorno ${Math.round(times.trip)} ms`}
          {times.back !== undefined && ` · rientro ${Math.round(times.back)} ms`}
        </span>
      </header>
      {!code && <p>Inquadra di nuovo il codice QR sullo schermo del Master.</p>}
      {notice && (
        <p role="alert" className="rounded-lg bg-rose-950 px-4 py-3 text-rose-100">
          {notice}
        </p>
      )}
      {view && !view.sheet && <Roster view={view} say={say} />}
      {view?.sheet && (
        <Sheet key={view.sheet.unitId} sheet={view.sheet} view={view} say={say} code={code} />
      )}
    </div>
  )
}

function Roster({ view, say }: { view: View; say: (m: PhoneRequest) => void }) {
  return (
    <section className="flex flex-col gap-3">
      <h1 className="font-display text-2xl font-semibold">Chi sei?</h1>
      {view.roster.length === 0 && <p>Il Master non ha ancora creato i personaggi.</p>}
      {view.roster.map((r) => (
        <button
          key={r.unitId}
          type="button"
          disabled={r.taken}
          className={`${SECONDARY} text-left`}
          onClick={() => say({ type: 'CLAIM', unitId: r.unitId })}
        >
          {r.name}
          {r.taken && <span className="block text-sm font-normal text-slate-400">Già scelto</span>}
        </button>
      ))}
    </section>
  )
}

function Gauge({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <span className="rounded-md bg-slate-900 px-3 py-2 tabular-nums">
      <span className="text-sm text-slate-400">{label}</span> {value}/{max}
    </span>
  )
}

function Sheet({
  sheet,
  view,
  say,
  code,
}: {
  sheet: PlayerSheet
  view: View
  say: (m: PhoneRequest) => void
  code: string
}) {
  const [using, setUsing] = useState<Ability | null>(null)
  const last = view.proposals.at(-1)
  const deciding = last?.status === 'rolled' ? last : null
  const c = sheet.character
  const fighting = view.phase === 'active' && sheet.combatantId !== null

  return (
    <>
      <section className="flex items-center gap-4">
        <img
          src={`/img/${sheet.unitId}?k=${code}`}
          alt=""
          className="h-20 w-20 rounded-lg bg-slate-800 object-cover"
          onError={(e) => (e.currentTarget.hidden = true)}
        />
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl font-semibold">{sheet.name}</h1>
          {c && <p className="text-slate-300">{[c.identity, `livello ${c.level}`].join(', ')}</p>}
          <button
            type="button"
            className="text-sm text-slate-400 underline"
            onClick={() => say({ type: 'RELEASE' })}
          >
            Cambia personaggio
          </button>
        </div>
      </section>
      <section aria-label="Risorse" className="flex flex-wrap gap-2">
        <Gauge label="PV" {...sheet.hp} />
        <Gauge label="PM" {...sheet.mp} />
        {c && <Gauge label="PI" value={c.ip} max={c.maxIp} />}
        {c && (
          <span className="rounded-md bg-slate-900 px-3 py-2" data-testid="fabula">
            <span className="text-sm text-slate-400">Punti Fabula</span> {c.fabulaPoints}
          </span>
        )}
        {sheet.statuses.map((s) => (
          <span key={s} className="rounded-md bg-amber-900 px-3 py-2">
            {STATUS[s]}
          </span>
        ))}
      </section>

      {deciding ? (
        <Decide proposal={deciding} sheet={sheet} say={say} />
      ) : using && fighting ? (
        <Aim
          ability={using}
          view={view}
          onBack={() => setUsing(null)}
          onRoll={(targetIds) => {
            say({ type: 'INTENT', requestId: randomId(), abilityId: using.id, targetIds })
            setUsing(null)
          }}
        />
      ) : (
        <section className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold">Abilità</h2>
          {!fighting && <p className="text-slate-400">Le userai quando inizia lo scontro.</p>}
          {sheet.abilities
            .filter((a) => a.rules)
            .map((a) => (
              <button
                key={a.id}
                type="button"
                disabled={!fighting}
                className={`${SECONDARY} py-2 text-left`}
                onClick={() => setUsing(a)}
              >
                {a.name}
                <span className="block text-sm font-normal text-slate-400">{summary(a)}</span>
              </button>
            ))}
        </section>
      )}

      {last && last.status !== 'rolled' && (
        <p data-testid="last" className="rounded-lg bg-slate-900 px-4 py-3">
          {sheet.abilities.find((a) => a.id === last.abilityId)?.name}: {STATE[last.status]}
        </p>
      )}
      {c && <Details sheet={sheet} />}
    </>
  )
}

function summary({ rules }: Ability): string {
  if (!rules) return ''
  const { check, amount, cost } = rules
  return [
    check && `${check.attributes.map((x) => SHORT[x]).join(' + ')} ${signed(check.modifier)}`,
    amount && (amount.highRoll ? `TM ${signed(amount.flat)}` : String(amount.flat)),
    cost &&
      `${cost.amount} ${cost.resource === 'mp' ? 'PM' : 'PI'}${cost.perTarget ? ' × bersaglio' : ''}`,
  ]
    .filter(Boolean)
    .join(' · ')
}
const signed = (n: number) => (n < 0 ? `− ${-n}` : `+ ${n}`)

function Aim({
  ability,
  view,
  onBack,
  onRoll,
}: {
  ability: Ability
  view: View
  onBack: () => void
  onRoll: (targetIds: string[]) => void
}) {
  const [targets, setTargets] = useState<string[]>([])
  const blows = ability.iterations
  const max = blows ?? ability.rules?.maxTargets ?? 1
  const pick = (id: string) =>
    setTargets((list) => {
      if (blows === null && list.includes(id)) return list.filter((x) => x !== id)
      if (max === 1) return [id]
      return list.length < max ? [...list, id] : list
    })
  const sides = [
    ['enemy', 'Nemici'],
    ['ally', 'Party'],
  ] as const

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-lg font-semibold">{ability.name}</h2>
      {ability.rules?.text && <p className="whitespace-pre-line">{ability.rules.text}</p>}
      <p className="text-slate-400">
        {blows ? `Scegli ${blows} colpi, anche sullo stesso` : `Bersagli: fino a ${max}`}
      </p>
      {sides.map(([side, title]) => (
        <div key={side} className="flex flex-col gap-2">
          <h3 className="text-sm text-slate-400">{title}</h3>
          {view.field
            .filter((x) => x.side === side)
            .map((x) => {
              const times = targets.filter((t) => t === x.id).length
              return (
                <button
                  key={x.id}
                  type="button"
                  aria-pressed={times > 0}
                  className={`${times > 0 ? PRIMARY : SECONDARY} text-left`}
                  onClick={() => pick(x.id)}
                >
                  {x.name}
                  {times > 1 && ` × ${times}`}
                  <span className="ml-2 text-sm font-normal">
                    {[
                      x.ko ? 'KO' : x.crisis ? 'Crisi' : '',
                      x.hp ? `PV ${x.hp.value}/${x.hp.max}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </button>
              )
            })}
        </div>
      ))}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={SECONDARY}
          onClick={() => (targets.length > 0 ? setTargets([]) : onBack())}
        >
          {targets.length > 0 ? 'Azzera' : 'Indietro'}
        </button>
        <button
          type="button"
          className={PRIMARY}
          disabled={targets.length === 0 || (blows !== null && targets.length < blows)}
          onClick={() => onRoll(targets)}
        >
          {ability.rules?.check ? 'Tira' : 'Usa'}
        </button>
      </div>
    </section>
  )
}

export function RollLine({ roll }: { roll: Roll }) {
  return (
    <p className="text-lg tabular-nums" data-testid="roll">
      {roll.dice.map((d) => `${SHORT[d.attribute]} d${d.size}: ${d.value}`).join(' · ')}
      {roll.modifier !== 0 && ` ${signed(roll.modifier)}`}
      {roll.bond !== null && ` + ${roll.bond} (legame)`}
      {' = '}
      <strong className="text-2xl">{rollTotal(roll)}</strong>
      <span className="ml-3 text-slate-300">TM {highRoll(roll)}</span>
      {isCritical(roll) && <strong className="ml-3 text-amber-300">Critico!</strong>}
      {isFumble(roll) && <strong className="ml-3 text-rose-300">Fallimento critico</strong>}
    </p>
  )
}

function Decide({
  proposal,
  sheet,
  say,
}: {
  proposal: Proposal
  sheet: PlayerSheet
  say: (m: PhoneRequest) => void
}) {
  const roll = proposal.roll
  const c = sheet.character
  if (!roll || !c) return null
  const can = c.fabulaPoints > 0 && !isFumble(roll)
  const traits: [string, (0 | 1)[]][] = [
    [`Ritira ${SHORT[roll.dice[0].attribute]}`, [0]],
    [`Ritira ${SHORT[roll.dice[1].attribute]}`, [1]],
    ['Ritira entrambi', [0, 1]],
  ]
  return (
    <section className="flex flex-col gap-3 rounded-xl bg-slate-900 p-4">
      <h2 className="font-display text-lg font-semibold">
        {sheet.abilities.find((a) => a.id === proposal.abilityId)?.name}
      </h2>
      <RollLine roll={roll} />
      {proposal.amount !== null && <p>Valore: {proposal.amount}</p>}
      {can && (
        <>
          <h3 className="text-sm text-slate-400">Invoca un Tratto (1 Punto Fabula)</h3>
          <div className="grid grid-cols-3 gap-2">
            {traits.map(([label, dice]) => (
              <button
                key={label}
                type="button"
                className={SECONDARY}
                onClick={() => say({ type: 'TRAIT', proposalId: proposal.id, dice })}
              >
                {label}
              </button>
            ))}
          </div>
          {roll.bond === null && c.bonds.length > 0 && (
            <>
              <h3 className="text-sm text-slate-400">Invoca un Legame (1 Punto Fabula)</h3>
              {c.bonds.map((b, bond) => (
                <button
                  key={b.name}
                  type="button"
                  className={SECONDARY}
                  onClick={() => say({ type: 'BOND', proposalId: proposal.id, bond })}
                >
                  {b.name} + {b.feelings.length}
                </button>
              ))}
            </>
          )}
        </>
      )}
      <button
        type="button"
        className={PRIMARY}
        onClick={() => say({ type: 'SUBMIT', proposalId: proposal.id })}
      >
        Invia al Master
      </button>
    </section>
  )
}

function Details({ sheet }: { sheet: PlayerSheet }) {
  const c = sheet.character
  if (!c) return null
  const blocks: [string, string][] = [
    ['Tratti', [c.identity, c.theme, c.origin].filter(Boolean).join('\n')],
    [
      'Difese',
      `Difesa ${c.defense}\nDifesa magica ${c.magicDefense}\nIniziativa ${signed(c.initiative)}`,
    ],
    ...c.classes.map((k): [string, string] => [
      `${k.name}, livello ${k.level}`,
      k.skills.map((s) => `${s.name} (${s.level})\n${s.text}`).join('\n\n'),
    ]),
    [
      'Equipaggiamento',
      c.equipment.map((e) => `${e.name}${e.equipped ? ' (in uso)' : ''}\n${e.text}`).join('\n'),
    ],
    ...c.sections.map((s): [string, string] => [s.title, s.text]),
    ['Appunti', c.playerNotes],
  ]
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-display text-lg font-semibold">Scheda</h2>
      <p className="tabular-nums">
        {(Object.keys(SHORT) as Attribute[])
          .map((a) => `${SHORT[a]} d${c.attributes[a]}`)
          .join(' · ')}
      </p>
      {blocks
        .filter(([, text]) => text.trim())
        .map(([title, text], i) => (
          <details key={i} className="rounded-lg bg-slate-900 px-4 py-3">
            <summary className="cursor-pointer font-semibold">{title}</summary>
            <p className="mt-2 whitespace-pre-line text-slate-200">{text}</p>
          </details>
        ))}
    </section>
  )
}
