import { Radio } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useBattleStore, useShowStore } from '@/app/store'
import { isResting, type WorldMap } from '@/domain'
import { Button } from '@/shared/ui/Button'

type Props = {
  map: Pick<WorldMap, 'id' | 'picture'>
  onSend: () => void
  className?: string
  iconClassName?: string
  /** After the words, while the map can go on air. */
  children?: ReactNode
}

/** "Manda in onda" of a map, or why it cannot go now. */
export function SendMapButton({
  map,
  onSend,
  className,
  iconClassName = 'h-4 w-4',
  children,
}: Props) {
  const { t } = useTranslation()
  const onAir = useShowStore((s) => s.show.map?.mapId === map.id)
  const resting = useShowStore((s) => isResting(s.show))
  const battle = useBattleStore((s) => s.battle.phase !== 'idle')
  const free = !onAir && !resting && !battle && map.picture !== null
  return (
    <Button variant="primary" className={className} disabled={!free} onClick={onSend}>
      <Radio className={iconClassName} aria-hidden="true" />
      {t(
        onAir
          ? 'stage.preview.alreadyOnAir'
          : resting
            ? 'stage.preview.resting'
            : battle
              ? 'maps.regia.battle'
              : 'stage.preview.goLive',
      )}
      {free && children}
    </Button>
  )
}
