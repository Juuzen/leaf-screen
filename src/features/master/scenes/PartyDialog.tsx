import { Radio } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useUnits } from '@/app/library/hooks'
import { useBattleStore } from '@/app/store'
import type { Encounter, Unit } from '@/domain'
import { Button } from '@/shared/ui/Button'

import { PartyPicker } from './PartyPicker'
import { useLaunchEncounter, usePartyChoice } from './useSendEncounter'

const close = () => usePartyChoice.setState({ encounter: null })

/** Asks who fights an encounter about to go on air (see useSendEncounter). */
export function PartyDialog() {
  const encounter = usePartyChoice((s) => s.encounter)
  const party = useUnits('party')
  if (!encounter || !party) return null
  return <Choice key={encounter.id} encounter={encounter} party={party} />
}

function Choice({ encounter, party }: { encounter: Encounter; party: Unit[] }) {
  const { t } = useTranslation()
  const id = useId()
  const launch = useLaunchEncounter()
  const dialog = useRef<HTMLDialogElement>(null)
  const send = useRef<HTMLButtonElement>(null)
  const [chosen, setChosen] = useState(() => party.filter((u) => u.fielded).map((u) => u.id))
  // Under the banner of an ended battle the sheets do not have the last PV yet: the field does.
  const field = useBattleStore((s) => s.battle.combatants)
  const now = party.map((u) => {
    const live = field.find((c) => c.unitId === u.id)
    return live ? { ...u, hp: live.hp } : u
  })

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
    send.current?.focus()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onClose={close}
      className="m-auto w-[min(34rem,95vw)] rounded-xl border border-edge bg-canvas text-ink backdrop:bg-black/60"
    >
      <form
        className="flex flex-col gap-4 p-5"
        // The Enter that opened the dialog, still held down, must not send it.
        onKeyDown={(e) => e.key === 'Enter' && e.repeat && e.preventDefault()}
        onSubmit={(e) => {
          e.preventDefault()
          dialog.current?.close()
          void launch(encounter, chosen)
        }}
      >
        <div className="flex flex-col gap-1">
          <h2 id={`${id}-title`} className="font-heading text-xl font-bold tracking-wide">
            {t('scenes.party.title')}
          </h2>
          <p id={`${id}-text`} className="truncate font-display text-muted">
            {encounter.name}
          </p>
        </div>
        <PartyPicker party={now} selected={chosen} onChange={setChosen} />
        {/* Always there, so the buttons do not move. */}
        <p role="status" className="min-h-5 text-sm text-muted">
          {chosen.length === 0 && t('scenes.party.nobody')}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => dialog.current?.close()}>{t('library.delete.cancel')}</Button>
          <Button ref={send} type="submit" variant="primary">
            <Radio className="h-4 w-4" aria-hidden="true" />
            {t('stage.preview.goLive')}
          </Button>
        </div>
      </form>
    </dialog>
  )
}
