import { create } from 'zustand'

/**
 * What the GM is looking at in the Regia: the open area and the selected scene,
 * or a map in their place. Selecting
 * never touches the player screen. Kept outside the page, so a trip to another section (an
 * editor, the battle) comes back to the same place.
 */
type RegiaState = {
  areaId: string | null
  sceneId: string | null
  /** The selected map; the area stays open behind it. */
  mapId: string | null
  openArea: (areaId: string) => void
  openMap: (mapId: string) => void
  select: (sceneId: string | null) => void
  /** Opens the scene's area with the scene selected (e.g. back from its editor). */
  reveal: (areaId: string, sceneId: string) => void
}

export const useRegia = create<RegiaState>()((set) => ({
  areaId: null,
  sceneId: null,
  mapId: null,
  openArea: (areaId) =>
    set((s) => (s.areaId === areaId ? { mapId: null } : { areaId, sceneId: null, mapId: null })),
  openMap: (mapId) => set({ mapId }),
  select: (sceneId) => set({ sceneId }),
  reveal: (areaId, sceneId) => set({ areaId, sceneId, mapId: null }),
}))
