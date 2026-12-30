import { Play } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { createEmptyShow, type BattleState, type ShowState, type Transition } from '@/domain'
import { ProgramScreen, ScaledStage } from '@/features/display'
import { Button } from '@/shared/ui/Button'

/** Black stays this long before the encounter comes in. */
const BLACK_MS = 300

/**
 * How the encounter takes the screen, from black, as the players will see it: it is their
 * screen, small. Plays when another entrance is chosen, or on request.
 */
export function TransitionPreview({
  battle,
  transition,
  fadeSeconds,
}: {
  battle: BattleState
  transition: Transition | null
  fadeSeconds: number
}) {
  const { t } = useTranslation()
  /** How many times it was asked to play, and which of them has left the black. */
  const [run, setRun] = useState(0)
  const [entered, setEntered] = useState(0)
  const entrance = `${transition} ${fadeSeconds}`
  const [seen, setSeen] = useState(entrance)
  if (seen !== entrance) {
    setSeen(entrance)
    setRun(run + 1)
  }

  useEffect(() => {
    if (entered === run) return
    const timer = setTimeout(() => setEntered(run), BLACK_MS)
    return () => clearTimeout(timer)
  }, [entered, run])

  const show = useMemo<ShowState>(
    () =>
      entered === run
        ? { ...createEmptyShow(), mode: 'battle', cue: run * 2, fadeSeconds, transition }
        : { ...createEmptyShow(), cue: run * 2 - 1, fadeSeconds: 0 },
    [entered, run, fadeSeconds, transition],
  )

  return (
    <div className="flex flex-col items-start gap-3">
      <div aria-hidden="true" className="pointer-events-none w-full rounded-lg ring-1 ring-edge">
        <ScaledStage>
          <ProgramScreen battle={battle} show={show} />
        </ScaledStage>
      </div>
      <Button onClick={() => setRun(run + 1)}>
        <Play className="h-4 w-4" aria-hidden="true" />
        {t('sceneEditor.play')}
      </Button>
    </div>
  )
}
