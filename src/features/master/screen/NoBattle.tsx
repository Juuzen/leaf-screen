import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useEncounters } from '@/app/library/hooks'

import { SendEncounterButton } from '../scenes/SendEncounterButton'
import { sectionPath } from '../shell/sections'

/** The Battle page with no battle: the encounters that can go on air. */
export function NoBattle() {
  const { t } = useTranslation()
  const encounters = useEncounters()
  if (!encounters) return null
  return (
    // On the left: the floating preview sits on the right.
    <section aria-labelledby="no-battle-title" className="flex w-full max-w-3xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h2 id="no-battle-title" className="font-heading text-xl tracking-wide text-ink">
          {t('master.noBattle.title')}
        </h2>
        <p className="text-sm text-muted">
          {t(encounters.length > 0 ? 'master.noBattle.hint' : 'encounters.empty')}{' '}
          <Link
            to={sectionPath('encounters')}
            className="font-medium text-accent-ink underline-offset-4 hover:text-accent-ink-strong hover:underline focus-visible:outline-2 focus-visible:outline-focus"
          >
            {t('master.noBattle.goToEncounters')}
          </Link>
        </p>
      </header>
      <ul aria-labelledby="no-battle-title" className="flex flex-col gap-2">
        {encounters.map((encounter) => (
          <li key={encounter.id} className="card flex items-center gap-3 rounded-md px-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display font-semibold tracking-wide text-ink">
                {encounter.name}
              </span>
              <span className="text-sm text-muted tabular-nums">
                {t('scenes.summary', {
                  party: encounter.partyUnitIds.length,
                  enemies: encounter.enemies.reduce((sum, e) => sum + e.count, 0),
                })}
              </span>
            </span>
            <SendEncounterButton scene={encounter} variant="secondary" />
          </li>
        ))}
      </ul>
    </section>
  )
}
