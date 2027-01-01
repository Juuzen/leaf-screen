import { Minus, MonitorOff, MonitorUp, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useScene } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { stepClock } from '@/app/show/clocks'
import { useOnAirId } from '@/app/show/onAir'
import { showStore, useShowStore } from '@/app/store'
import { isClockComplete, splitPies, type Clock } from '@/domain'
import { ClockPies } from '@/features/display'
import { Button } from '@/shared/ui/Button'
import { Menu, type MenuItem } from '@/shared/ui/Menu'

/** Side of the pies by how many there are: all take about the same room. */
const PIE_SIZES = [40, 34, 26]

const ICON_BUTTON = 'w-8 px-0!'

/** One clock, with everything the GM can do to it. */
export function ClockRow({ clock, onEdit }: { clock: Clock; onEdit: () => void }) {
  const { t } = useTranslation()
  const { id, name, total, done, sceneId } = clock
  const onAirId = useOnAirId()
  const onAirScene = useScene(onAirId)
  const resting = useShowStore((s) => s.show.rest !== null)
  // What the players may see is what the Master last told them.
  const listed = useShowStore((s) => s.show.clocks.list.some((c) => c.id === id))
  const shown = useShowStore((s) => s.show.clocks.window?.clockId === id)
  const Icon = shown ? MonitorOff : MonitorUp

  const moves: MenuItem[] = [
    ...(sceneId === null
      ? []
      : [
          {
            label: t('clocks.moveToCampaign'),
            onSelect: () => void library.editClock(id, { sceneId: null }),
          },
        ]),
    ...(onAirScene && sceneId !== onAirId
      ? [
          {
            label: t('clocks.moveToOnAir', { name: onAirScene.name }),
            onSelect: () => void library.editClock(id, { sceneId: onAirId }),
          },
        ]
      : []),
  ]
  return (
    <li className="card flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md px-3 py-2">
      {/* As the players see it: on the colours of their windows, also on a light console. */}
      <span className="flex min-w-14 justify-center rounded-md bg-window-mid px-1.5 py-1">
        <ClockPies total={total} done={done} size={PIE_SIZES[splitPies(total).length - 1]!} />
      </span>
      <span className="min-w-20 flex-1 font-display leading-tight font-semibold tracking-wide wrap-break-word text-ink">
        {name}
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <span className="min-w-10 text-right text-sm text-ink-soft tabular-nums">
          {done}/{total}
        </span>
        <Button
          size="sm"
          className={ICON_BUTTON}
          disabled={resting || done === 0}
          aria-label={t('clocks.remove', { name })}
          title={t('clocks.remove', { name })}
          onClick={() => void stepClock(id, -1)}
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button
          size="sm"
          className={ICON_BUTTON}
          disabled={resting || isClockComplete(clock)}
          aria-label={t('clocks.add', { name })}
          title={t('clocks.add', { name })}
          onClick={() => void stepClock(id, 1)}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button
          size="sm"
          className={`${ICON_BUTTON} ${shown ? 'bg-accent/20! ring-focus!' : ''}`}
          disabled={resting || !listed}
          aria-pressed={shown}
          aria-label={t(shown ? 'clocks.hideOne' : 'clocks.showOne', { name })}
          title={t(shown ? 'clocks.hideOne' : 'clocks.showOne', { name })}
          onClick={() =>
            showStore
              .getState()
              .dispatch(shown ? { type: 'HIDE_CLOCKS' } : { type: 'SHOW_CLOCKS', clockId: id })
          }
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </Button>
        {!resting && (
          <Menu
            label={t('clocks.actions', { name })}
            items={[
              { label: t('clocks.edit'), onSelect: onEdit },
              ...moves,
              {
                label: t('clocks.delete'),
                danger: true,
                items: [
                  {
                    label: t('clocks.confirmDelete', { name }),
                    danger: true,
                    onSelect: () => void library.deleteClock(id),
                  },
                ],
              },
            ]}
          />
        )}
      </span>
    </li>
  )
}
