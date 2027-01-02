import { Navigate, type RouteObject } from 'react-router'

import { NotFoundPage } from './NotFoundPage'

/** Party and Enemies share one library page, one kind of sheet each. */
const LIBRARY_SECTIONS = [
  { path: 'party', kind: 'party' },
  { path: 'enemies', kind: 'enemy' },
] as const

// Each window loads only its own page (code splitting). The service worker
// precaches every chunk, so lazy loading still works offline.
export const routes: RouteObject[] = [
  { path: '/', element: <Navigate to="/master" replace /> },
  {
    path: '/master',
    lazy: async () => {
      const [{ MasterLayout }, { openSession }] = await Promise.all([
        import('@/features/master/shell/MasterLayout'),
        import('@/app/show/session'),
      ])
      await openSession()
      return { Component: MasterLayout }
    },
    children: [
      { index: true, element: <Navigate to="stage" replace /> },
      {
        path: 'stage',
        lazy: async () => ({
          Component: (await import('@/features/master/stage/RegiaPage')).RegiaPage,
        }),
      },
      {
        path: 'battle',
        lazy: async () => ({
          Component: (await import('@/features/master/screen/ScreenControlPage')).ScreenControlPage,
        }),
      },
      {
        path: 'encounters',
        lazy: async () => ({
          Component: (await import('@/features/master/encounters/EncountersPage')).EncountersPage,
        }),
      },
      // Older bookmarks: the battle page was "screen", scenes had a page of their own.
      { path: 'screen', element: <Navigate to="../battle" replace /> },
      { path: 'scenes', element: <Navigate to="../stage" replace /> },
      ...LIBRARY_SECTIONS.map(({ path, kind }): RouteObject => ({
        path,
        lazy: async () => {
          const { UnitLibraryPage } = await import('@/features/master/library/UnitLibraryPage')
          return { element: <UnitLibraryPage kind={kind} /> }
        },
      })),
      {
        path: 'scenes/:sceneId',
        lazy: async () => ({
          Component: (await import('@/features/master/scenes/SceneEditorPage')).SceneEditorPage,
        }),
      },
      {
        path: 'effects',
        lazy: async () => ({
          Component: (await import('@/features/master/studio/EffectsPage')).EffectsPage,
        }),
      },
      {
        path: 'effects/:effectId',
        lazy: async () => ({
          Component: (await import('@/features/master/studio/EffectEditorPage')).EffectEditorPage,
        }),
      },
      {
        path: 'maps',
        lazy: async () => ({
          Component: (await import('@/features/master/maps/MapsPage')).MapsPage,
        }),
      },
      {
        path: 'maps/:mapId',
        lazy: async () => ({
          Component: (await import('@/features/master/maps/MapEditorPage')).MapEditorPage,
        }),
      },
      {
        path: 'clocks',
        lazy: async () => ({
          Component: (await import('@/features/master/clocks/ClocksPage')).ClocksPage,
        }),
      },
      {
        path: 'audio',
        lazy: async () => ({
          Component: (await import('@/features/master/assets/AudioLibraryPage')).AudioLibraryPage,
        }),
      },
      {
        path: 'video',
        lazy: async () => ({
          Component: (await import('@/features/master/assets/VideoLibraryPage')).VideoLibraryPage,
        }),
      },
      {
        path: 'fonts',
        lazy: async () => ({
          Component: (await import('@/features/master/fonts/FontLibraryPage')).FontLibraryPage,
        }),
      },
      {
        path: 'settings',
        lazy: async () => ({
          Component: (await import('@/features/master/settings/SettingsPage')).SettingsPage,
        }),
      },
      {
        path: 'about',
        lazy: async () => ({
          Component: (await import('@/features/master/about/AboutPage')).AboutPage,
        }),
      },
    ],
  },
  {
    path: '/display',
    lazy: async () => ({ Component: (await import('@/features/display/DisplayPage')).DisplayPage }),
  },
  { path: '*', element: <NotFoundPage /> },
]
