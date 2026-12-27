import { ScrollText } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AFFINITY_ELEMENTS, derivedStats, type Ability, type Profile } from '@/domain'
import { GameTerm, StatusIcons, StudyText } from '@/features/display'

/**
 * The enemy's sheet at hand during the battle, for the GM alone: defenses, affinities, the
 * special rules and the text of what it can do.
 */
export function SheetSummary({
  profile,
  abilities,
}: {
  profile: Profile
  abilities: readonly Ability[]
}) {
  const { t } = useTranslation()
  const { defense, magicDefense } = derivedStats(profile)
  const affinities = AFFINITY_ELEMENTS.filter((e) => profile.affinities[e])
  return (
    <details className="text-sm text-soft">
      <summary className="inline-flex cursor-pointer items-center gap-1.5 text-muted hover:text-ink-soft">
        <ScrollText className="h-4 w-4" aria-hidden="true" />
        {t('master.detail.sheet')}
      </summary>
      <div className="mt-2 flex max-h-72 max-w-prose flex-col gap-2 overflow-y-auto">
        <p>
          {[
            t('master.detail.sheetLevel', { level: profile.level }),
            t(`profile.ranks.${profile.rank}`),
            t(`profile.species.${profile.species}`),
            `${t('profile.defenseShort')} ${defense}`,
            `${t('profile.magicDefenseShort')} ${magicDefense}`,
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
        {[...profile.rules, ...abilities]
          .filter((entry) => entry.text)
          .map((entry) => (
            <div key={entry.id}>
              <h4 className="font-semibold text-ink">{entry.name}</h4>
              <StudyText text={entry.text} />
            </div>
          ))}
      </div>
    </details>
  )
}
