import { AnimatePresence, motion } from 'motion/react'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import {
  AFFINITY_ELEMENTS,
  ATTRIBUTES,
  studyEntries,
  type LiveStudy,
  type StudyAbility,
  type StudyEntry,
} from '@/domain'

import { HUD_FREE_LEFT } from '../hud/hudLayout'
import { STAGE_WIDTH } from '../stage/stageScale'
import { GameTerm } from '../symbols/GameTerm'
import { StudyText } from './StudyText'

/** Under the banner of the action, between the two columns of the HUD. */
const TOP = 150
const MAX_HEIGHT = 880
const SIDE_GAP = 40

function Fact({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-[26px] leading-8 text-window-strong/70">{label}</dt>
      <dd className="text-[34px] leading-10 font-bold tabular-nums">{children}</dd>
    </div>
  )
}

function Identity({ identity }: Pick<LiveStudy, 'identity'>) {
  const { t } = useTranslation()
  const { rank, species, maxHp, maxMp } = identity
  return (
    <dl className="grid grid-cols-4 gap-6">
      {rank && <Fact label={t('study.rank')}>{t(`profile.ranks.${rank}`)}</Fact>}
      {species && <Fact label={t('study.species')}>{t(`profile.species.${species}`)}</Fact>}
      <Fact label={<GameTerm id="hp">{t('study.maxHp')}</GameTerm>}>{maxHp}</Fact>
      <Fact label={<GameTerm id="mp">{t('study.maxMp')}</GameTerm>}>{maxMp}</Fact>
    </dl>
  )
}

type Defenses = NonNullable<LiveStudy['defenses']>

function Traits({ defenses }: { defenses: Defenses }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-4">
      {defenses.traits && (
        <p>
          <strong>{t('study.traits')}:</strong> {defenses.traits}
        </p>
      )}
      <dl className="grid grid-cols-6 gap-6">
        {ATTRIBUTES.map((attribute) => (
          <Fact key={attribute} label={t(`profile.attributesShort.${attribute}`)}>
            d{defenses.attributes[attribute]}
          </Fact>
        ))}
        <Fact label={t('profile.defenseShort')}>{defenses.defense}</Fact>
        <Fact label={t('profile.magicDefenseShort')}>{defenses.magicDefense}</Fact>
      </dl>
    </div>
  )
}

function Affinities({ defenses }: { defenses: Defenses }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-bold">{t('study.affinities')}</h3>
      <ul className="grid grid-cols-3 gap-3">
        {AFFINITY_ELEMENTS.map((element) => {
          const affinity = defenses.affinities[element]
          return (
            <li
              key={element}
              className="flex items-baseline justify-between rounded-lg bg-scrim/45 px-4 py-2 ring-1 ring-white/20"
            >
              <GameTerm id={element}>{t(`elements.${element}`)}</GameTerm>
              <span className={affinity ? 'text-[30px] font-bold' : 'text-window-strong/50'}>
                {affinity ? t(`profile.affinitiesShort.${affinity}`) : '—'}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Check, damage, cost, target and duration, as far as they are said. */
function AbilityFacts({ ability }: { ability: StudyAbility }) {
  const { t } = useTranslation()
  const { check, amount, element, mpCost, target, duration } = ability
  const damage = amount !== null && `[${t('study.highRoll')} + ${amount}]`
  const facts: { id: string; content: ReactNode }[] = []
  if (check) {
    const dice = check.attributes.map((a) => t(`profile.attributesShort.${a}`)).join(' + ')
    const { bonus } = check
    const sign = bonus > 0 ? ` +${bonus}` : bonus < 0 ? ` −${-bonus}` : ''
    facts.push({ id: 'check', content: `[${dice}]${sign}` })
  }
  if (damage || element) {
    facts.push({
      id: 'damage',
      content: (
        <>
          {damage}
          {damage && element && ' '}
          {element && <GameTerm id={element}>{t(`elements.${element}`)}</GameTerm>}
        </>
      ),
    })
  }
  if (mpCost !== null) {
    facts.push({
      id: 'cost',
      content: <GameTerm id="mp">{t('study.cost', { count: mpCost })}</GameTerm>,
    })
  }
  if (target) facts.push({ id: 'target', content: target })
  if (duration) facts.push({ id: 'duration', content: duration })
  if (facts.length === 0) return null
  return (
    <p className="flex flex-wrap items-baseline gap-x-5 font-bold">
      {facts.map(({ id, content }) => (
        <span key={id}>{content}</span>
      ))}
    </p>
  )
}

/** One piece of an ability; only the first has its facts, the others say where they are. */
function AbilityPart({ entry }: { entry: Extract<StudyEntry, { kind: 'ability' }> }) {
  const { t } = useTranslation()
  const { ability, part, parts } = entry
  const text = ability.parts[part]
  const name =
    parts > 1 ? t('study.part', { name: ability.name, part: part + 1, parts }) : ability.name
  return (
    <div className="flex flex-col gap-1">
      <h3
        className={`font-display font-bold tracking-wide ${part === 0 ? 'text-[34px] leading-11' : 'text-[26px] text-window-strong/70'}`}
      >
        {ability.type ? <GameTerm id={ability.type}>{name}</GameTerm> : name}
      </h3>
      {part === 0 && <AbilityFacts ability={ability} />}
      {text && <StudyText text={text} />}
    </div>
  )
}

function Entry({ study, entry }: { study: LiveStudy; entry: StudyEntry }) {
  if (entry.kind === 'identity') return <Identity identity={study.identity} />
  if (entry.kind === 'ability') return <AbilityPart entry={entry} />
  if (!study.defenses) return null
  return entry.kind === 'traits' ? (
    <Traits defenses={study.defenses} />
  ) : (
    <Affinities defenses={study.defenses} />
  )
}

/** Whether something is left below. */
const hasMore = (el: HTMLElement) => el.scrollTop + el.clientHeight < el.scrollHeight - 4

function StudyBody({ study }: { study: LiveStudy }) {
  const body = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)

  // Nobody scrolls here: the Master says which entry goes to the top.
  useLayoutEffect(() => {
    const el = body.current
    if (!el) return
    const top = [...el.children].find(
      (child) => (child as HTMLElement).dataset.entry === study.entryId,
    )
    el.scrollTop = (top as HTMLElement | undefined)?.offsetTop ?? 0
    setMore(hasMore(el))
  }, [study])

  return (
    <div
      ref={body}
      data-testid="study-body"
      onScroll={(e) => setMore(hasMore(e.currentTarget))}
      className={`relative flex min-h-0 flex-col gap-7 overflow-hidden scroll-smooth text-[28px] leading-9 motion-reduce:scroll-auto ${
        more ? 'mask-b-from-90%' : ''
      }`}
    >
      {studyEntries(study).map((entry) => (
        <div key={entry.id} data-entry={entry.id}>
          <Entry study={study} entry={entry} />
        </div>
      ))}
    </div>
  )
}

/**
 * What the players have learnt of an enemy, over the battle and between the two columns of the
 * HUD. It holds only what the Master sent, and scrolls only when the Master says so.
 */
export function StudyWindow({ study }: { study: LiveStudy | null }) {
  const { t } = useTranslation()
  const left = HUD_FREE_LEFT + SIDE_GAP
  return (
    <AnimatePresence>
      {study && (
        <motion.section
          key="study"
          aria-label={t('study.title', { name: study.name })}
          className="jrpg-window absolute! flex h-auto! flex-col gap-4 px-8!"
          style={{ top: TOP, left, width: STAGE_WIDTH - 2 * left, maxHeight: MAX_HEIGHT }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
        >
          <h2 className="shrink-0 border-b border-white/25 pb-3 font-display text-5xl font-bold tracking-wide">
            {study.name}
          </h2>
          <StudyBody study={study} />
        </motion.section>
      )}
    </AnimatePresence>
  )
}
