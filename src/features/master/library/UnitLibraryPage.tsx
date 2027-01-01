import { MonitorPlay, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { useUnits } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { createUnit, type UnitKind } from '@/domain'
import { Button } from '@/shared/ui/Button'

import { CreatureImport, ImportOutcome, type ImportReport } from './ImportCreatures'
import { PartyLayoutEditor } from './PartyLayoutEditor'
import { UnitEditor } from './UnitEditor'
import { UnitList } from './UnitList'

/**
 * Preparation library for one kind of sheet: Party (characters) or Enemies (bestiary).
 * List on the left, the selected sheet's editor on the right.
 */
export function UnitLibraryPage({ kind }: { kind: UnitKind }) {
  const { t } = useTranslation()
  const units = useUnits(kind)
  const [params, setParams] = useSearchParams()
  const [createdId, setCreatedId] = useState<string | null>(null)
  const [report, setReport] = useState<ImportReport | null>(null)
  const [layingOut, setLayingOut] = useState(false)
  const title = t(kind === 'party' ? 'master.nav.party' : 'master.nav.enemies')

  const requested = params.get('id')
  const selected = units?.find((u) => u.id === requested) ?? units?.[0] ?? null
  const select = (id: string | null) =>
    setParams(id ? { id } : {}, { replace: true, preventScrollReset: true })

  const create = async () => {
    const unit = await library.saveUnit(
      createUnit({ id: crypto.randomUUID(), kind, name: t(`library.create.${kind}`), maxHp: 10 }),
    )
    setCreatedId(unit.id)
    select(unit.id)
  }

  return (
    <section aria-labelledby="library-title" className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h2 id="library-title" className="font-heading text-3xl font-bold tracking-wide">
            {title}
          </h2>
          {units && <span className="text-sm text-muted tabular-nums">{units.length}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {kind === 'enemy' && (
            <CreatureImport
              onDone={(done) => {
                setReport(done)
                const last = done.created.at(-1)
                if (last) select(last.id)
              }}
            />
          )}
          {kind === 'party' && (
            <Button disabled={!units?.length} onClick={() => setLayingOut(true)}>
              <MonitorPlay className="h-4 w-4" aria-hidden="true" />
              {t('library.formation.open')}
            </Button>
          )}
          <Button variant="primary" onClick={() => void create()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t(`library.create.${kind}`)}
          </Button>
        </div>
      </header>
      {report && <ImportOutcome report={report} onClose={() => setReport(null)} />}

      {units === undefined ? null : units.length === 0 ? (
        <p className="max-w-prose text-base text-soft">{t(`library.empty.${kind}`)}</p>
      ) : (
        <div className="grid items-start gap-8 @4xl:grid-cols-[18rem_minmax(0,1fr)]">
          <div className="@4xl:sticky @4xl:top-22">
            <UnitList
              kind={kind}
              units={units}
              selectedId={selected?.id ?? null}
              onSelect={select}
            />
          </div>
          {selected ? (
            <UnitEditor
              key={selected.id}
              unit={selected}
              autoFocusName={selected.id === createdId}
              onDeleted={() => select(null)}
            />
          ) : (
            <p className="text-muted">{t('library.select')}</p>
          )}
        </div>
      )}
      {layingOut && units && (
        <PartyLayoutEditor party={units} onClose={() => setLayingOut(false)} />
      )}
    </section>
  )
}
