import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import type { StudyAbility } from '@/domain'

import { GameTerm } from '../symbols/GameTerm'

/** Check, damage, cost, target and duration, as far as they are said. */
export function AbilityFacts({ ability }: { ability: StudyAbility }) {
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
