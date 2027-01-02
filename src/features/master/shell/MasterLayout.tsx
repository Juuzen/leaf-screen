import { Outlet } from 'react-router'

import { usePartyWriteBack } from '@/app/library/hooks'
import { useBattleShowLink } from '@/app/show/battleLink'
import { useBattleTimer } from '@/app/show/battleTimer'
import { useClocksOnAir } from '@/app/show/clocks'
import { useLiveSceneRefresh } from '@/app/show/liveScene'
import { useRestTimer } from '@/app/show/rest'
import { useTextAutoHide } from '@/app/show/textAutoHide'
import { useTravelOnAir } from '@/app/show/travel'
import { useLiveMapRefresh } from '@/app/show/worldMap'

import { FloatingPreview } from '../preview/FloatingPreview'
import { useHasPreview } from '../preview/useHasPreview'
import { PartyDialog } from '../scenes/PartyDialog'
import { useAutoEnd } from '../screen/autoEnd'
import { InterruptBattleDialog } from '../stage/InterruptBattleDialog'
import { useMasterSync } from '../useMasterSync'
import { CommandStrip } from './CommandStrip'
import { LeaveBattleDialog } from './LeaveBattleDialog'
import { useCloseGuard } from './leaveApp'
import { MasterSidebar } from './MasterSidebar'
import { useSectionShortcuts } from './useSectionShortcuts'

/**
 * Master app shell. Sync with the player screen and the global shortcuts live here, so they
 * keep running whichever section is open.
 */
export function MasterLayout() {
  const displays = useMasterSync()
  useSectionShortcuts()
  usePartyWriteBack()
  useLiveSceneRefresh()
  useLiveMapRefresh()
  useBattleShowLink()
  // After the link: it reads the intro that the link has just put on air.
  useBattleTimer()
  useAutoEnd()
  useRestTimer()
  useClocksOnAir()
  useTravelOnAir()
  useTextAutoHide()
  useCloseGuard()
  const hasPreview = useHasPreview()

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <MasterSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <CommandStrip displays={displays} />
        <main className="@container flex-1 p-6">
          <Outlet />
        </main>
      </div>
      {/* Above every section: the GM can keep an eye on the player screen while editing sheets. */}
      {hasPreview && <FloatingPreview />}
      <PartyDialog />
      <InterruptBattleDialog />
      <LeaveBattleDialog />
    </div>
  )
}
