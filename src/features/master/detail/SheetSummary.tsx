import { ScrollText } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import {
  AFFINITY_ELEMENTS,
  ATTRIBUTES,
  derivedStats,
  isStudied,
  studyAbility,
  type Ability,
  type Profile,
  type RuleSection,
} from '@/domain'
import { AbilityFacts, GameTerm, StatusIcons, StudyText } from '@/features/display'

type Entry = { id: string; name: string; text: string; facts?: ReactNode }

/** Entries under a title; nothing at all without entries. */
function Group({ title, entries }: { title: string; entries: readonly Entry[] }) {
  const id = useId()
  if (entries.length === 0) return null
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 border-t border-line pt-2">
      <h4 id={id} className="text-xs font-medium tracking-wide text-muted uppercase">
        {title}
      </h4>
      {entries.map((entry) => (
        <div key={entry.id}>
          <h5 className="font-semibold text-ink">{entry.name}</h5>
          {entry.facts}
          {entry.text && <StudyText text={entry.text} />}
        </div>
      ))}
    </section>
  )
}

/**
 * The enemy's whole sheet at hand during the battle, for the GM alone: what the study window
 * can show, and everything it never does.
 */
export function SheetSummary({
  profile,
  abilities,
}: {
  profile: Profile
  abilities: readonly Ability[]
}) {
  const { t } = useTranslation()
  const { defense, magicDefense, initiative } = derivedStats(profile)
  const affinities = AFFINITY_ELEMENTS.filter((e) => profile.affinities[e])
  const story = [
    profile.villain && t(`profile.villains.${profile.villain}`),
    profile.phases > 0 && t('master.detail.phases', { count: profile.phases }),
    profile.multipart,
  ].filter(Boolean)
  const rules = (section: RuleSection) => (
    <Group
      title={t(`profile.ruleSections.${section}`)}
      entries={profile.rules.filter((r) => r.section === section)}
    />
  )
  const withFacts = (list: readonly Ability[]): Entry[] =>
    list.map((a) => ({
      id: a.id,
      name: a.name,
      text: a.text,
      facts: <AbilityFacts ability={studyAbility(a)} />,
    }))
  return (
    <details className="text-sm text-soft">
      <summary className="inline-flex cursor-pointer items-center gap-1.5 text-muted hover:text-ink-soft">
        <ScrollText className="h-4 w-4" aria-hidden="true" />
        {t('master.detail.sheet')}
      </summary>
      {/* On a low window it gives way, so the abilities below stay in reach. */}
      <div className="mt-2 flex max-h-[clamp(8rem,100vh-32rem,40vh)] max-w-prose flex-col gap-2 overflow-y-auto">
        <p>
          {[
            t('master.detail.sheetLevel', { level: profile.level }),
            t(`profile.ranks.${profile.rank}`),
            t(`profile.species.${profile.species}`),
          ].join(' · ')}
        </p>
        {story.length > 0 && <p>{story.join(' · ')}</p>}
        <p>
          {ATTRIBUTES.map(
            (a) => `${t(`profile.attributesShort.${a}`)} d${profile.attributes[a]}`,
          ).join(' · ')}
        </p>
        <p>
          {[
            `${t('profile.defenseShort')} ${defense}`,
            `${t('profile.magicDefenseShort')} ${magicDefense}`,
            `${t('profile.initiative')} ${initiative}`,
          ].join(' · ')}
        </p>
        {profile.traits && <p>{profile.traits}</p>}
        {affinities.length > 0 && (
          <p className="flex flex-wrap gap-x-4">
            {affinities.map((element) => (
              <span key={element}>
                <GameTerm id={element}>{t(`elements.${element}`)}</GameTerm>{' '}
                {t(`profile.affinitiesShort.${profile.affinities[element]!}`)}
              </span>
            ))}
          </p>
        )}
        {profile.statusImmunities.length > 0 && (
          <div className="flex items-center gap-2">
            {t('master.detail.immuneTo')}
            <StatusIcons statuses={profile.statusImmunities} size={20} />
          </div>
        )}
        {rules('special')}
        <Group
          title={t('master.detail.attacks')}
          entries={withFacts(abilities.filter(isStudied))}
        />
        <Group
          title={t('master.detail.otherActions')}
          entries={withFacts(abilities.filter((a) => !isStudied(a)))}
        />
        {rules('gear')}
        {rules('notes')}
      </div>
    </details>
  )
}
