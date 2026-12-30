import { Flag, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useEncounters } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { createEncounter, type ShowDefaults, type SoundSettings } from '@/domain'
import { Button } from '@/shared/ui/Button'

import { OutcomesDialog } from '../outcomes/OutcomesDialog'
import { BattleInProgressNote } from '../scenes/SendEncounterButton'
import { scenePath } from '../shell/sections'
import { EncounterTable } from './EncounterTable'

/** Every encounter, whatever its area: where the GM prepares them, and can send them on air. */
export function EncountersPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const encounters = useEncounters()
  const [busy, setBusy] = useState(false)
  const [outcomes, setOutcomes] = useState<{
    defaults: ShowDefaults
    sounds: SoundSettings
  } | null>(null)

  const create = async () => {
    setBusy(true)
    const id = crypto.randomUUID()
    await library.addScene(createEncounter(id, t('stage.scenes.newBattle')), null)
    void navigate(`${scenePath(id)}?new=1`)
  }

  const editOutcomes = async () =>
    setOutcomes({
      defaults: await library.getShowDefaults(),
      sounds: await library.getSoundSettings(),
    })

  if (!encounters) return null
  return (
    <section
      aria-labelledby="encounters-title"
      className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-12"
    >
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2
            id="encounters-title"
            className="font-heading text-3xl font-bold tracking-wide text-ink-strong"
          >
            {t('master.nav.encounters')}
          </h2>
          <p className="max-w-prose text-sm text-muted">{t('encounters.intro')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void editOutcomes()}>
            <Flag className="h-4 w-4" aria-hidden="true" />
            {t('outcome.settings.open')}
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void create()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('stage.scenes.newBattle')}
          </Button>
        </div>
      </header>
      <BattleInProgressNote />
      {encounters.length === 0 ? (
        <p className="max-w-prose rounded-lg border border-dashed border-edge px-5 py-8 text-sm text-soft">
          {t('encounters.empty')}
        </p>
      ) : (
        <EncounterTable encounters={encounters} />
      )}
      {outcomes && <OutcomesDialog {...outcomes} onClose={() => setOutcomes(null)} />}
    </section>
  )
}
