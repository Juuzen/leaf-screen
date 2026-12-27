import { useTranslation } from 'react-i18next'

import { useCombatants } from '@/app/store'
import type { Side } from '@/domain'

import { DeployPopover } from '../screen/Deploy'
import { FieldCard } from './FieldCard'

function FieldGroup({ side }: { side: Side }) {
  const { t } = useTranslation()
  const combatants = useCombatants(side)
  const title = t(side === 'ally' ? 'master.party' : 'master.enemies')

  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 px-1 text-xs font-medium tracking-wide text-muted uppercase">
        {title}
        <span className="text-faint tabular-nums">
          <span className="sr-only">{t('master.combatant.count')} </span>
          {combatants.length}
        </span>
      </h3>
      {combatants.length === 0 ? (
        <p className="px-1 text-sm text-faint">
          {t(side === 'ally' ? 'master.emptyParty' : 'master.emptyEnemies')}
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {combatants.map((c, i) => (
            <FieldCard key={c.id} combatant={c} index={i} count={combatants.length} />
          ))}
        </ul>
      )}
    </section>
  )
}

/** Left pane of the cockpit: who is on the field, party then enemies, as compact cards. */
export function FieldPane() {
  const { t } = useTranslation()
  return (
    <section aria-labelledby="field-title" className="panel flex min-h-0 flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 id="field-title" className="font-heading text-lg tracking-wide text-ink">
          {t('master.field.title')}
        </h2>
        <DeployPopover />
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-3">
        <FieldGroup side="ally" />
        <FieldGroup side="enemy" />
      </div>
    </section>
  )
}
