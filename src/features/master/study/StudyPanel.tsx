import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { useUnit } from '@/app/library/hooks'
import { showStudy } from '@/app/show/study'
import { useCombatant, useShowStore } from '@/app/store'
import {
  availableLevels,
  studyEntries,
  type LiveStudy,
  type StudyEntry,
  type StudyLevel,
} from '@/domain'
import { Button } from '@/shared/ui/Button'

const LEVELS: readonly StudyLevel[] = [1, 2, 3]

/** How much of the enemy the players see: each level adds to the one before. */
function LevelPicker({ study }: { study: LiveStudy }) {
  const { t } = useTranslation()
  const combatant = useCombatant(study.combatantId)
  const available = availableLevels(useUnit(combatant?.unitId ?? null))
  return (
    <div
      role="radiogroup"
      aria-label={t('master.study.level')}
      className="inline-flex flex-wrap rounded-md bg-field p-1 ring-1 ring-edge"
    >
      {LEVELS.map((level) => {
        const on = study.level === level
        const empty = !available.includes(level)
        return (
          <button
            key={level}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={!combatant || empty}
            title={
              combatant ? (empty ? t('master.study.noLevel') : undefined) : t('master.study.gone')
            }
            onClick={() => void showStudy(study.combatantId, level)}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-40 ${
              on
                ? 'bg-accent/20 text-ink-strong ring-1 ring-focus'
                : 'text-soft hover:text-ink-strong'
            }`}
          >
            {t(`master.study.levels.${level}`)}
          </button>
        )
      })}
    </div>
  )
}

/**
 * The remote control of the study window, while it is on air. The GM may not see the player
 * screen: instead of dragging a scrollbar, they choose which entry goes to the top.
 */
export function StudyPanel() {
  const { t } = useTranslation()
  const titleId = useId()
  const study = useShowStore((s) => s.show.study)
  const dispatch = useShowStore((s) => s.dispatch)
  if (!study) return null

  const entries = studyEntries(study)
  const at = entries.findIndex((e) => e.id === study.entryId)
  const goTo = (entry: StudyEntry | undefined) =>
    entry && dispatch({ type: 'SET_STUDY_ENTRY', entryId: entry.id })
  const nameOf = (entry: StudyEntry) => {
    if (entry.kind !== 'ability') return t(`master.study.entry.${entry.kind}`)
    const { ability, part, parts } = entry
    return parts > 1 ? t('study.part', { name: ability.name, part: part + 1, parts }) : ability.name
  }

  return (
    <section
      aria-labelledby={titleId}
      className="flex shrink-0 flex-col gap-3 rounded-lg bg-panel p-3 ring-3 ring-tally"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 id={titleId} className="min-w-0 flex-1 truncate font-semibold text-ink-strong">
          {t('master.study.onAir', { name: study.name })}
        </h2>
        <LevelPicker study={study} />
        <Button size="sm" onClick={() => dispatch({ type: 'SET_STUDY', study: null })}>
          <X className="h-4 w-4" aria-hidden="true" />
          {t('master.study.close')}
        </Button>
      </div>
      <div className="flex items-start gap-3">
        <div className="flex shrink-0 gap-1.5">
          <Button
            aria-label={t('master.study.previous')}
            title={t('master.study.previous')}
            disabled={at <= 0}
            onClick={() => goTo(entries[at - 1])}
            className="w-12 px-0!"
          >
            <ChevronUp className="h-5 w-5" aria-hidden="true" />
          </Button>
          <Button
            aria-label={t('master.study.next')}
            title={t('master.study.next')}
            disabled={at === entries.length - 1}
            onClick={() => goTo(entries[at + 1])}
            className="w-12 px-0!"
          >
            <ChevronDown className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
        <ol
          aria-label={t('master.study.entries')}
          className="flex max-h-32 min-w-0 flex-wrap gap-1.5 overflow-y-auto p-0.5"
        >
          {entries.map((entry) => {
            const on = entry.id === study.entryId
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  aria-current={on || undefined}
                  onClick={() => goTo(entry)}
                  className={`min-h-9 rounded-md px-3 py-1.5 text-left text-sm ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-focus ${
                    on
                      ? 'bg-accent/20 text-ink-strong ring-focus'
                      : 'bg-raised text-ink-soft ring-stroke hover:bg-hover'
                  }`}
                >
                  {nameOf(entry)}
                </button>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
