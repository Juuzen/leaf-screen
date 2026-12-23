import { useState } from 'react'
import { useStore } from 'zustand'

import { useUnits } from '@/app/library/hooks'
import { useBattleStore } from '@/app/store'
import { highRoll, isCritical, isFumble, rollTotal, type Ability, type Unit } from '@/domain'
import { parseWholeNumber } from '@/shared/lib/numbers'
import { Button } from '@/shared/ui/Button'

import {
  AFFINITIES,
  afterAffinity,
  defaultOutcomes,
  type Affinity,
  type Outcome,
  type ProposalProblem,
} from './proposal'
import type { Proposal } from './protocol'
import type { Room } from './room'
import { useRoom } from './useCompanionRoom'

const AFFINITY: Record<Affinity, string> = {
  normal: 'Normale',
  vulnerable: 'Vulnerabile ×2',
  resistant: 'Resistente ½',
  immune: 'Immune',
  absorbs: 'Assorbe',
}
const PROBLEM: Record<ProposalProblem, string> = {
  actorGone: 'Il personaggio non è più in campo.',
  targetGone: 'Un bersaglio non è più in campo: rifiuta e fai ritirare.',
  notEnoughMp: 'Il personaggio non ha più abbastanza PM.',
  nothingToDo: 'Scrivi un valore: questa abilità non ne calcola uno.',
}

/**
 * SPIKE: what the players ask for, over every section. A queue of its own: approving never
 * touches the action the GM is composing.
 */
export function ProposalQueue() {
  const room = useRoom((s) => s.room)
  return room && <Queue room={room} />
}

function Queue({ room }: { room: Room }) {
  const proposals = useStore(room.store, (s) => s.proposals)
  const units = useUnits('party') ?? []
  const open = proposals.filter((p) => p.status === 'pending' || p.status === 'rolled')
  if (open.length === 0) return null
  return (
    <aside
      aria-label="Richieste dei giocatori"
      className="fixed right-4 bottom-4 z-40 flex max-h-[80vh] w-96 flex-col gap-3 overflow-y-auto"
    >
      {open.map((p) => {
        const unit = units.find((u) => u.id === p.unitId)
        const ability = unit?.abilities.find((a) => a.id === p.abilityId)
        // A new roll starts the card again from the new numbers.
        const key = `${p.id}:${p.status}`
        return unit && ability ? (
          <Card key={key} proposal={p} unit={unit} ability={ability} room={room} />
        ) : null
      })}
    </aside>
  )
}

type CardProps = { proposal: Proposal; unit: Unit; ability: Ability; room: Room }

function Card({ proposal, unit, ability, room }: CardProps) {
  const combatants = useBattleStore((s) => s.battle.combatants)
  const [outcomes, setOutcomes] = useState(() => defaultOutcomes(proposal))
  const [problem, setProblem] = useState<ProposalProblem | null>(null)
  const { roll } = proposal
  const change = (index: number, next: Partial<Outcome>) =>
    setOutcomes((list) => list.map((o, i) => (i === index ? { ...o, ...next } : o)))

  return (
    <article
      aria-label={`${unit.name}: ${ability.name}`}
      className="flex flex-col gap-3 rounded-xl border border-focus/60 bg-panel p-4 text-sm shadow-[0_10px_30px_rgba(0,0,0,0.55)]"
    >
      <h3 className="font-heading text-lg font-semibold">
        {unit.name}: {ability.name}
      </h3>
      {roll && (
        <p className="tabular-nums">
          Prova <strong className="text-lg">{rollTotal(roll)}</strong> (
          {roll.dice.map((d) => d.value).join(' + ')}), TM {highRoll(roll)}
          {isCritical(roll) && <strong className="ml-2 text-warning-ink">Critico</strong>}
          {isFumble(roll) && <strong className="ml-2 text-danger-ink">Fallimento critico</strong>}
        </p>
      )}
      {proposal.status === 'rolled' ? (
        <p className="text-muted">Il giocatore sta decidendo.</p>
      ) : (
        <>
          {ability.rules?.text && (
            <p className="max-h-24 overflow-y-auto whitespace-pre-line text-soft">
              {ability.rules.text}
            </p>
          )}
          {outcomes.map((o, i) => (
            <Target
              key={i}
              name={combatants.find((c) => c.id === o.targetId)?.name ?? 'Non in campo'}
              outcome={o}
              ability={ability}
              onChange={(next) => change(i, next)}
            />
          ))}
          {problem && (
            <p role="alert" className="text-danger-ink">
              {PROBLEM[problem]}
            </p>
          )}
        </>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => room.reject(proposal.id)}>
          Rifiuta
        </Button>
        {proposal.status === 'pending' && (
          <Button
            variant="primary"
            onClick={() => void room.approve(proposal.id, outcomes).then(setProblem)}
          >
            Approva
          </Button>
        )}
      </div>
    </article>
  )
}

function Target({
  name,
  outcome: o,
  ability,
  onChange,
}: {
  name: string
  outcome: Outcome
  ability: Ability
  onChange: (next: Partial<Outcome>) => void
}) {
  const result =
    ability.kind && o.amount !== null ? afterAffinity(ability.kind, o.amount, o.affinity) : null
  return (
    <fieldset className="flex flex-col gap-2 rounded-lg bg-field p-3">
      <legend className="sr-only">{name}</legend>
      <div className="flex items-center justify-between gap-2">
        <strong className="truncate">{name}</strong>
        <span data-testid="result" className="tabular-nums">
          {o.missed
            ? 'Mancato'
            : result
              ? `${result.kind === 'heal' ? 'Cura' : 'Danno'} ${result.amount}`
              : 'Nessun valore'}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" aria-pressed={o.missed} onClick={() => onChange({ missed: !o.missed })}>
          {o.missed ? 'Segna colpito' : 'Segna mancato'}
        </Button>
        {ability.kind && (
          <input
            aria-label={`Valore per ${name}`}
            inputMode="numeric"
            className="h-8 w-16 rounded bg-raised px-2 tabular-nums"
            value={o.amount ?? ''}
            onChange={(e) => onChange({ amount: parseWholeNumber(e.target.value) })}
          />
        )}
        {ability.kind === 'damage' && !o.missed && (
          <select
            aria-label={`Affinità di ${name}`}
            className="h-8 rounded bg-raised px-2"
            value={o.affinity}
            onChange={(e) => onChange({ affinity: e.target.value as Affinity })}
          >
            {AFFINITIES.map((a) => (
              <option key={a} value={a}>
                {AFFINITY[a]}
              </option>
            ))}
          </select>
        )}
      </div>
    </fieldset>
  )
}
