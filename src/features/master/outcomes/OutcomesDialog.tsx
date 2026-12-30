import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { library } from '@/app/library/library'
import {
  DEFAULT_OUTCOMES,
  resolveOutcomes,
  type EncounterOutcomes,
  type OutcomeMusic,
  type ShowDefaults,
  type SoundSettings,
} from '@/domain'
import { Button } from '@/shared/ui/Button'

import { SaveIndicator } from '../library/SaveIndicator'
import { useAutosave } from '../library/useAutosave'
import { OutcomeCards } from './OutcomeCards'

/** Read again first: the rest of these settings belongs to other pages. */
async function save(value: EncounterOutcomes) {
  const show = await library.getShowDefaults()
  await library.saveShowDefaults({ ...show, outcomes: resolveOutcomes(value, DEFAULT_OUTCOMES) })
  const sounds = await library.getSoundSettings()
  const music = (own: OutcomeMusic | null) => own ?? { assetId: null, loop: false }
  await library.saveSoundSettings({
    ...sounds,
    outcomes: { victory: music(value.victory.music), defeat: music(value.defeat.music) },
  })
}

type Props = {
  /** As they are when it opens. */
  defaults: ShowDefaults
  sounds: SoundSettings
  onClose: () => void
}

/** How every battle ends, unless its encounter says otherwise. Saves by itself. */
export function OutcomesDialog({ defaults, sounds, onClose }: Props) {
  const { t } = useTranslation()
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [value, setValue] = useState<EncounterOutcomes>(() => ({
    ...defaults.outcomes,
    victory: { ...defaults.outcomes.victory, music: sounds.outcomes.victory },
    defeat: { ...defaults.outcomes.defeat, music: sounds.outcomes.defeat },
  }))
  const status = useAutosave(value, save)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto max-h-[92dvh] w-[min(64rem,95vw)] flex-col rounded-xl border border-edge bg-canvas text-ink backdrop:bg-black/60 open:flex"
    >
      <header className="flex shrink-0 items-center gap-4 border-b border-line px-5 py-3">
        <h2 id={titleId} className="min-w-0 flex-1 font-heading text-xl font-bold tracking-wide">
          {t('outcome.settings.title')}
        </h2>
        <SaveIndicator status={status} />
        <Button variant="ghost" onClick={() => dialog.current?.close()}>
          <X className="h-4 w-4" aria-hidden="true" />
          {t('outcome.settings.close')}
        </Button>
      </header>
      {/* Relative: the hidden file inputs scroll with it, instead of stretching the dialog. */}
      <div className="relative flex min-h-0 flex-col gap-5 overflow-y-auto p-5">
        <p className="max-w-prose text-sm text-muted">{t('outcome.settings.intro')}</p>
        <OutcomeCards value={value} onChange={setValue} />
      </div>
    </dialog>
  )
}
