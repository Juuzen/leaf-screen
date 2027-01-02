import { render, screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'

import { AboutPage } from './about/AboutPage'
import { AudioLibraryPage } from './assets/AudioLibraryPage'
import { VideoLibraryPage } from './assets/VideoLibraryPage'
import { ClocksPage } from './clocks/ClocksPage'
import { EncountersPage } from './encounters/EncountersPage'
import { FontLibraryPage } from './fonts/FontLibraryPage'
import { UnitLibraryPage } from './library/UnitLibraryPage'
import { SceneEditorPage } from './scenes/SceneEditorPage'
import { ScreenControlPage } from './screen/ScreenControlPage'
import { SettingsPage } from './settings/SettingsPage'
import { MapEditorPage } from './maps/MapEditorPage'
import { MapsPage } from './maps/MapsPage'
import { MasterLayout } from './shell/MasterLayout'
import { RegiaPage } from './stage/RegiaPage'
import { EffectEditorPage } from './studio/EffectEditorPage'
import { EffectsPage } from './studio/EffectsPage'

/** Renders the Master shell eagerly (no lazy routes), at the battle page by default. */
export function renderMaster(path = '/master/battle') {
  const router = createMemoryRouter(
    [
      {
        path: '/master',
        element: <MasterLayout />,
        children: [
          { path: 'stage', element: <RegiaPage /> },
          { path: 'battle', element: <ScreenControlPage /> },
          { path: 'encounters', element: <EncountersPage /> },
          { path: 'party', element: <UnitLibraryPage kind="party" /> },
          { path: 'enemies', element: <UnitLibraryPage kind="enemy" /> },
          { path: 'scenes/:sceneId', element: <SceneEditorPage /> },
          { path: 'effects', element: <EffectsPage /> },
          { path: 'effects/:effectId', element: <EffectEditorPage /> },
          { path: 'maps', element: <MapsPage /> },
          { path: 'maps/:mapId', element: <MapEditorPage /> },
          { path: 'clocks', element: <ClocksPage /> },
          { path: 'audio', element: <AudioLibraryPage /> },
          { path: 'video', element: <VideoLibraryPage /> },
          { path: 'fonts', element: <FontLibraryPage /> },
          { path: 'settings', element: <SettingsPage /> },
          { path: 'about', element: <AboutPage /> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

/** jsdom has no modal dialogs. */
export function fakeDialogs() {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
}

export const partyDialog = () => screen.findByRole('dialog', { name: 'Chi scende in campo?' })

/** An encounter goes on air with the party already chosen. Needs fakeDialogs. */
export async function confirmParty(user: UserEvent) {
  await user.click(within(await partyDialog()).getByRole('button', { name: 'Manda in onda' }))
}
