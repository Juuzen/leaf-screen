import { MonitorOff, MonitorUp, Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAllScenes, useClocks } from '@/app/library/hooks'
import { useOnAirId } from '@/app/show/onAir'
import { showStore, useShowStore } from '@/app/store'
import { isClockComplete, type Clock } from '@/domain'
import { Button } from '@/shared/ui/Button'

import { ClockForm } from './ClockForm'
import { ClockRow } from './ClockRow'

/** Opens the window with every clock on the player screen, or closes it. */
function ShowAllButton() {
  const { t } = useTranslation()
  const open = useShowStore((s) => s.show.clocks.window !== null)
  const empty = useShowStore((s) => s.show.clocks.list.length === 0)
  const resting = useShowStore((s) => s.show.rest !== null)
  const Icon = open ? MonitorOff : MonitorUp
  return (
    <Button
      variant={open ? 'secondary' : 'primary'}
      disabled={resting || (empty && !open)}
      title={empty && !open ? t('clocks.nothingToShow') : undefined}
      onClick={() =>
        showStore
          .getState()
          .dispatch(open ? { type: 'HIDE_CLOCKS' } : { type: 'SHOW_CLOCKS', clockId: null })
      }
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      {t(open ? 'clocks.hide' : 'clocks.showAll')}
    </Button>
  )
}

function Group({
  title,
  hint,
  clocks,
  onEdit,
}: {
  title: string
  hint?: string
  clocks: Clock[]
  onEdit: (id: string) => void
}) {
  const id = useId()
  if (clocks.length === 0) return null
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3 id={id} className="text-xs font-semibold tracking-wider text-muted uppercase">
        {title}
      </h3>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      <ul className="flex flex-col gap-2">
        {clocks.map((clock) => (
          <ClockRow key={clock.id} clock={clock} onEdit={() => onEdit(clock.id)} />
        ))}
      </ul>
    </section>
  )
}

type Props = {
  /** Every clock (the section of the menu), or those that matter now (Regia and Battle). */
  scope: 'all' | 'onAir'
}

/** The clocks and all the GM can do with them, the same wherever it opens. */
export function ClockManager({ scope }: Props) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState<string | null>(null)
  const clocks = useClocks()
  const scenes = useAllScenes()
  const onAirId = useOnAirId()
  const resting = useShowStore((s) => s.show.rest !== null)
  if (!clocks || !scenes) return null

  const edited = clocks.find((c) => c.id === editing) ?? null
  if ((edited || editing === 'new') && !resting) {
    return <ClockForm key={editing} clock={edited} onDone={() => setEditing(null)} />
  }

  const visible =
    scope === 'all' ? clocks : clocks.filter((c) => c.sceneId === null || c.sceneId === onAirId)
  const running = visible.filter((c) => !isClockComplete(c))
  const owners = scenes.filter((s) => running.some((c) => c.sceneId === s.id))
  // What is on air first.
  owners.sort((a, b) => Number(b.id === onAirId) - Number(a.id === onAirId))
  const group = { onEdit: setEditing }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <ShowAllButton />
        <Button disabled={resting} onClick={() => setEditing('new')}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('clocks.new')}
        </Button>
      </div>
      {resting && (
        <p role="status" className="text-sm text-warning-text">
          {t('clocks.resting')}
        </p>
      )}
      {visible.length === 0 && <p className="text-sm text-soft">{t('clocks.empty')}</p>}
      <Group
        title={t('clocks.campaign')}
        clocks={running.filter((c) => c.sceneId === null)}
        {...group}
      />
      {owners.map((scene) => (
        <Group
          key={scene.id}
          title={scene.id === onAirId ? t('clocks.onAir', { name: scene.name }) : scene.name}
          clocks={running.filter((c) => c.sceneId === scene.id)}
          {...group}
        />
      ))}
      <Group
        title={t('clocks.completed')}
        hint={t('clocks.completedHint')}
        clocks={visible.filter(isClockComplete)}
        {...group}
      />
    </div>
  )
}
