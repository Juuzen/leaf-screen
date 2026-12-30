import { Flag, Hourglass, Play } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useBattleActions, useBattleStore, useShowStore } from '@/app/store'
import {
  introEndsAt,
  MAX_OUTCOME_TEXT,
  OUTCOME_KINDS,
  SIDE_OUTCOMES,
  suggestedOutcome,
  type Outcome,
  type OutcomeKind,
  type SideOutcome,
} from '@/domain'
import { Button } from '@/shared/ui/Button'
import { Toggle } from '@/shared/ui/fields'
import { Popover } from '@/shared/ui/Popover'

import { OUTCOME_ICONS } from '../outcomes/outcomeIcons'
import { useAutoEndStore } from './autoEnd'
import { useSecondsLeft } from './useSecondsLeft'

const DANGER_TRIGGER =
  'control relief inline-flex h-10 shrink-0 items-center justify-center gap-1.5 bg-danger px-4 text-sm font-medium text-on-signal hover:bg-danger-hover focus-visible:outline-danger-focus aria-expanded:bg-danger-hover'

/** Outcome and banner text; the obvious outcome (all enemies or all allies KO) is preselected. */
function EndBattleForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const { dispatch } = useBattleActions()
  const textId = useId()
  const hintId = useId()
  const suggested = useBattleStore((s) => suggestedOutcome(s.battle))
  const [kind, setKind] = useState<OutcomeKind>(suggested ?? 'victory')
  const outcomes = useBattleStore((s) => s.battle.outcomes)
  /** null until the GM writes: the words set for the ending chosen. */
  const [written, setWritten] = useState<string | null>(null)
  const text = written ?? outcomes[kind].text
  /** What the banner says when left empty. */
  const fallback = outcomes[kind].text || (kind === 'custom' ? '' : t(`outcome.default.${kind}`))
  const missing = text.trim() === '' && fallback === ''

  // A battle about to end by itself waits for the choice.
  useEffect(() => {
    useAutoEndStore.setState({ held: true })
    return () => useAutoEndStore.setState({ held: false })
  }, [])

  const submit = () => {
    if (missing) return
    const outcome: Outcome = { kind, text: text.trim() }
    if (dispatch({ type: 'END_BATTLE', outcome, now: Date.now() }).ok) onDone()
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <h2 className="font-heading text-lg tracking-wide text-ink">{t('master.battle.endTitle')}</h2>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-xs font-medium tracking-wide text-muted uppercase">
          {t('master.battle.endKind')}
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {OUTCOME_KINDS.map((k) => {
            const Icon = OUTCOME_ICONS[k]
            return (
              <label
                key={k}
                className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm text-ink-soft ring-1 ring-edge transition-colors hover:bg-raised has-checked:bg-command/20 has-checked:ring-accent has-focus-visible:outline-2 has-focus-visible:outline-focus"
              >
                <input
                  type="radio"
                  name="outcome-kind"
                  value={k}
                  checked={kind === k}
                  onChange={() => setKind(k)}
                  className="sr-only"
                />
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {t(`outcome.kinds.${k}`)}
              </label>
            )
          })}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1">
        <label htmlFor={textId} className="text-xs font-medium tracking-wide text-muted uppercase">
          {t('master.battle.endText')}
        </label>
        <input
          id={textId}
          value={text}
          maxLength={MAX_OUTCOME_TEXT}
          aria-describedby={hintId}
          aria-invalid={missing || undefined}
          placeholder={fallback}
          onChange={(e) => setWritten(e.target.value)}
          className="h-10 rounded-md bg-field px-3 text-sm text-ink ring-1 ring-edge placeholder:text-faint focus:ring-focus focus:outline-none"
        />
        <p id={hintId} className="text-xs text-muted">
          {fallback
            ? t('master.battle.endTextDefault', { text: fallback })
            : t('master.battle.endTextRequired')}
        </p>
      </div>
      <Button type="submit" variant="primary" disabled={missing}>
        {t('master.battle.endShow')}
      </Button>
      <fieldset className="flex flex-col gap-2 border-t border-line pt-3">
        <legend className="sr-only">{t('master.battle.autoHere')}</legend>
        <p
          aria-hidden="true"
          className="mb-1 text-xs font-medium tracking-wide text-muted uppercase"
        >
          {t('master.battle.autoHere')}
        </p>
        {SIDE_OUTCOMES.map((side) => (
          <Toggle
            key={side}
            label={t(`master.battle.autoWhen.${side}`)}
            checked={outcomes[side].auto}
            onChange={(auto) => dispatch({ type: 'SET_AUTO_END', kind: side, auto })}
          />
        ))}
      </fieldset>
      <div className="border-t border-line pt-3">
        <Button
          variant="ghost"
          size="sm"
          title={t('master.battle.closeHint')}
          className="self-start text-danger-ink"
          onClick={() => dispatch({ type: 'END_ENCOUNTER' })}
        >
          {t('master.battle.endWithoutBanner')}
        </Button>
      </div>
    </form>
  )
}

/**
 * Shortcut when the ending is obvious (every enemy KO, or the whole party): one click puts
 * up the banner with its default text. The GM can still pick any ending from the form.
 */
function SuggestedOutcomeButton() {
  const { t } = useTranslation()
  const { dispatch } = useBattleActions()
  const suggested = useBattleStore((s) => suggestedOutcome(s.battle))
  if (!suggested) return null
  const Icon = OUTCOME_ICONS[suggested]
  return (
    <Button
      variant="primary"
      title={t(`master.battle.suggestHint.${suggested}`)}
      onClick={() =>
        dispatch({
          type: 'END_BATTLE',
          outcome: { kind: suggested, text: '' },
          now: Date.now(),
        })
      }
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      {t(`master.battle.suggest.${suggested}`)}
    </Button>
  )
}

function AutoEndCount({ name, at }: { name: string; at: number }) {
  const { t } = useTranslation()
  const seconds = useSecondsLeft(at)
  return <span aria-hidden="true">{t('master.battle.autoIn', { kind: name, seconds })}</span>
}

/** The battle is about to end by itself: how long before the banner, or go on fighting. */
function AutoEndNotice({ kind, at }: { kind: SideOutcome; at: number }) {
  const { t } = useTranslation()
  const { dispatch } = useBattleActions()
  const held = useAutoEndStore((s) => s.held)
  const name = t(`outcome.kinds.${kind}`)
  return (
    <>
      <span
        role="status"
        className="flex items-center gap-1.5 text-sm text-warning-note tabular-nums"
      >
        <Hourglass className="h-4 w-4" aria-hidden="true" />
        {held ? (
          t('master.battle.autoHeld', { kind: name })
        ) : (
          <>
            {/* The number changes too often to be read aloud each time. */}
            <span className="sr-only">{t('master.battle.autoSoon', { kind: name })}</span>
            {/* By its time: one that starts over must not count from the old one. */}
            <AutoEndCount key={at} name={name} at={at} />
          </>
        )}
      </span>
      <Button
        title={t('master.battle.goOnHint')}
        onClick={() => dispatch({ type: 'SET_AUTO_END', kind, auto: false })}
      >
        {t('master.battle.goOn')}
      </Button>
    </>
  )
}

/** The intro is playing: how long before the fighters come in, or give the encounter up. */
function IntroControls() {
  const { t } = useTranslation()
  const { dispatch } = useBattleActions()
  const seconds = useSecondsLeft(useShowStore((s) => introEndsAt(s.show.audio.intro)))
  return (
    <>
      <span
        role="status"
        title={t('master.battle.introHint')}
        className="flex items-center gap-1.5 text-sm text-warning-note tabular-nums"
      >
        <Hourglass className="h-4 w-4" aria-hidden="true" />
        {/* The number changes too often to be read aloud each time. */}
        {t('master.battle.intro')} <span aria-hidden="true">{seconds} s</span>
      </span>
      <Button
        variant="danger"
        title={t('master.battle.closeHint')}
        onClick={() => dispatch({ type: 'END_ENCOUNTER' })}
      >
        <Flag className="h-4 w-4" aria-hidden="true" />
        {t('master.battle.giveUp')}
      </Button>
    </>
  )
}

/** The banner is up: what it says, when the screen moves on, and the ways to change that. */
function EndedControls({ closesAt }: { closesAt: number }) {
  const { t } = useTranslation()
  const { dispatch } = useBattleActions()
  const outcome = useBattleStore((s) => s.battle.outcome)
  const toScene = useShowStore((s) => s.show.live !== null)
  const seconds = useSecondsLeft(closesAt)
  const Icon = outcome ? OUTCOME_ICONS[outcome.kind] : Flag
  return (
    <>
      <span role="status" className="flex items-center gap-1.5 text-sm text-soft tabular-nums">
        <Icon className="h-4 w-4" aria-hidden="true" />
        {outcome && t('master.battle.ended', { kind: t(`outcome.kinds.${outcome.kind}`) })}
        <span aria-hidden="true">
          · {t(toScene ? 'master.battle.toScene' : 'master.battle.toBlack', { seconds })}
        </span>
      </span>
      <Button
        variant="ghost"
        title={t('master.battle.resumeHint')}
        onClick={() => dispatch({ type: 'RESUME_BATTLE' })}
      >
        <Play className="h-4 w-4" aria-hidden="true" />
        {t('master.battle.resume')}
      </Button>
      <Button
        title={t('master.battle.closeHint')}
        onClick={() => dispatch({ type: 'END_ENCOUNTER' })}
      >
        {t('master.battle.closeNow')}
      </Button>
    </>
  )
}

/**
 * How the battle ends, on its page. Active → "End battle" puts the outcome banner up; after its
 * time the players go back to the scene by themselves. Meanwhile "Resume" goes back to fighting.
 */
export function BattlePhaseControls() {
  const { t } = useTranslation()
  const phase = useBattleStore((s) => s.battle.phase)
  const closesAt = useBattleStore((s) => s.battle.closesAt)
  const pending = useAutoEndStore((s) => s.pending)
  if (phase === 'idle') return null

  return (
    <div
      data-testid="battle-phase"
      data-phase={phase}
      className="flex flex-wrap items-center gap-2"
    >
      {phase === 'intro' && <IntroControls />}
      {phase === 'active' && (
        <>
          {pending && <AutoEndNotice {...pending} />}
          <SuggestedOutcomeButton />
          <Popover
            label={t('master.battle.end')}
            title={t('master.battle.endHint')}
            triggerClassName={DANGER_TRIGGER}
            panelClassName="w-[min(22rem,calc(100vw-2rem))]"
            trigger={
              <>
                <Flag className="h-4 w-4" aria-hidden="true" />
                {t('master.battle.end')}
              </>
            }
          >
            {(close) => <EndBattleForm onDone={close} />}
          </Popover>
        </>
      )}
      {closesAt !== null && <EndedControls closesAt={closesAt} />}
    </div>
  )
}
