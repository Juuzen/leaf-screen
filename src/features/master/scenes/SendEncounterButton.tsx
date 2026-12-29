import { Radio } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useBattleStore, useShowStore } from '@/app/store'
import { isFighting, isResting, type Encounter } from '@/domain'
import { Button } from '@/shared/ui/Button'

import { useSendEncounter } from './useSendEncounter'

type Props = {
  scene: Encounter
  /** Primary on the encounter's own page; secondary in lists, where many sit side by side. */
  variant?: 'primary' | 'secondary'
  className?: string
  iconClassName?: string
  /** After the words, while it can be pressed (the key that does the same). */
  children?: ReactNode
}

/**
 * Puts an encounter on air. One battle at a time: the one in progress must end first, and so
 * must the black of a rest.
 */
export function SendEncounterButton({
  scene,
  variant = 'primary',
  className,
  iconClassName = 'h-4 w-4',
  children,
}: Props) {
  const { t } = useTranslation()
  const send = useSendEncounter()
  const fighting = useBattleStore((s) => isFighting(s.battle))
  const onAir = useBattleStore((s) => s.battle.encounterId === scene.id) && fighting
  const resting = useShowStore((s) => isResting(s.show))
  return (
    <Button
      variant={variant}
      className={className}
      disabled={fighting || resting}
      title={fighting && !onAir ? t('encounters.busy') : undefined}
      onClick={() => void send(scene)}
    >
      <Radio className={iconClassName} aria-hidden="true" />
      {t(
        onAir
          ? 'stage.preview.alreadyOnAir'
          : resting
            ? 'stage.preview.resting'
            : 'stage.preview.goLive',
      )}
      {!fighting && !resting && children}
    </Button>
  )
}

/** Why no encounter can go on air now; nothing when they can, or when it is `besides` itself. */
export function BattleInProgressNote({ besides }: { besides?: string }) {
  const { t } = useTranslation()
  const shown = useBattleStore((s) => isFighting(s.battle) && s.battle.encounterId !== besides)
  return shown && <p className="text-sm text-warning-ink">{t('encounters.busy')}</p>
}
