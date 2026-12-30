import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { useAllScenes, useAreas } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import {
  isEncounter,
  MAX_CLOCK_DESCRIPTION,
  MAX_CLOCK_NAME,
  MAX_CLOCK_TOTAL,
  MIN_CLOCK_TOTAL,
  type Clock,
  type Scene,
} from '@/domain'
import { parseWholeNumber } from '@/shared/lib/numbers'
import { Button } from '@/shared/ui/Button'
import { NumberField, TextAreaField, TextField } from '@/shared/ui/fields'

const DEFAULT_TOTAL = 6

/** What the clock belongs to: the campaign, or any scene or encounter, area by area. */
function OwnerField({
  value,
  onChange,
}: {
  value: string | null
  onChange: (sceneId: string | null) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const areas = useAreas()
  const scenes = useAllScenes()
  const groups = [
    ...(areas ?? []).map(({ id: areaId, name }) => ({ areaId, name })),
    { areaId: null, name: t('clocks.noArea') },
  ].flatMap((group) => {
    const own = (scenes ?? []).filter((s) => s.areaId === group.areaId)
    return own.length > 0 ? [{ ...group, scenes: own }] : []
  })
  const nameOf = (scene: Scene) =>
    isEncounter(scene) ? t('clocks.encounter', { name: scene.name }) : scene.name
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium tracking-wide text-muted uppercase">
        {t('clocks.owner')}
      </label>
      <select
        id={id}
        // A clock of a scene shows its own only once the scenes are read.
        value={scenes ? (value ?? '') : ''}
        disabled={!scenes || !areas}
        onChange={(e) => onChange(e.target.value || null)}
        aria-describedby={`${id}-hint`}
        className="field h-10 w-full px-2 text-sm"
      >
        <option value="">{t('clocks.campaign')}</option>
        {groups.map((group) => (
          <optgroup key={group.areaId} label={group.name}>
            {group.scenes.map((scene) => (
              <option key={scene.id} value={scene.id}>
                {nameOf(scene)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <p id={`${id}-hint`} className="text-xs text-muted">
        {t('clocks.ownerHint')}
      </p>
    </div>
  )
}

type Props = {
  /** null = a new one. */
  clock: Clock | null
  onDone: () => void
}

/** Writes a clock, or changes one. Its successes change from the list, where the players see them. */
export function ClockForm({ clock, onDone }: Props) {
  const { t } = useTranslation()
  const titleId = useId()
  const [name, setName] = useState(clock?.name ?? '')
  const [description, setDescription] = useState(clock?.description ?? '')
  const [total, setTotal] = useState(String(clock?.total ?? DEFAULT_TOTAL))
  const [sceneId, setSceneId] = useState(clock?.sceneId ?? null)
  const [busy, setBusy] = useState(false)
  const slices = parseWholeNumber(total)
  const valid =
    name.trim() !== '' && slices !== null && slices >= MIN_CLOCK_TOTAL && slices <= MAX_CLOCK_TOTAL

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    const written = { name, description, total: slices, sceneId }
    if (clock) await library.editClock(clock.id, written)
    else await library.addClock({ ...written, done: 0 })
    onDone()
  }

  return (
    <form onSubmit={(e) => void save(e)} aria-labelledby={titleId} className="flex flex-col gap-4">
      <h3 id={titleId} className="font-heading text-lg font-bold tracking-wide text-ink">
        {t(clock ? 'clocks.editTitle' : 'clocks.newTitle')}
      </h3>
      <TextField
        label={t('clocks.name')}
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={MAX_CLOCK_NAME}
        required
        autoFocus
      />
      <TextAreaField
        label={t('clocks.description')}
        value={description}
        onValueChange={setDescription}
        hint={t('clocks.descriptionHint')}
        maxLength={MAX_CLOCK_DESCRIPTION}
      />
      <NumberField
        label={t('clocks.total', { min: MIN_CLOCK_TOTAL, max: MAX_CLOCK_TOTAL })}
        value={total}
        onValueChange={setTotal}
        min={MIN_CLOCK_TOTAL}
        max={MAX_CLOCK_TOTAL}
        className="w-48"
      />
      <OwnerField value={sceneId} onChange={setSceneId} />
      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>{t('clocks.cancel')}</Button>
        <Button type="submit" variant="primary" disabled={!valid || busy}>
          {t(clock ? 'clocks.save' : 'clocks.create')}
        </Button>
      </div>
    </form>
  )
}
