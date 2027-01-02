import { movePoint, WorldMapSchema, type NewWorldMap, type WorldMap } from '@/domain'
import type { LibraryDb } from '@/infra/library/libraryDb'

import { validMaps } from './rows'
import type { SettingsLibrary } from './settings'

/** The maps of the world. */
export function createMapLibrary(db: LibraryDb, now: () => number, settings: SettingsLibrary) {
  return {
    /** Every map, the oldest first. */
    async listMaps(): Promise<WorldMap[]> {
      const maps = validMaps(await db.maps.toArray())
      return maps.sort((a, b) => a.createdAt - b.createdAt || a.name.localeCompare(b.name))
    },

    async getMap(id: string): Promise<WorldMap | undefined> {
      const row = await db.maps.get(id)
      return row ? validMaps([row])[0] : undefined
    },

    async addMap(map: NewWorldMap): Promise<WorldMap> {
      const time = now()
      const row = { ...map, id: crypto.randomUUID(), createdAt: time, updatedAt: time }
      const parsed = WorldMapSchema.parse(row)
      await db.maps.add(parsed)
      return parsed
    },

    /**
     * Changes part of a map: the editor and the Regia each write their own, and only that. On
     * another picture the party keeps its place, as the cells and the texts do.
     */
    async updateMap(
      id: string,
      changes: Partial<NewWorldMap> | ((map: WorldMap) => Partial<NewWorldMap>),
    ): Promise<void> {
      await db.transaction('rw', db.maps, db.settings, async () => {
        const map = await this.getMap(id)
        if (!map) return
        const changed = typeof changes === 'function' ? changes(map) : changes
        const next = WorldMapSchema.parse({ ...map, ...changed, updatedAt: now() })
        await db.maps.put(next)
        if (!next.picture || next.picture.width === map.picture?.width) return
        const { place } = await settings.getWorldParty()
        if (place?.mapId !== id) return
        const moved = { mapId: id, ...movePoint(place, map.picture, next.picture) }
        await settings.updateWorldParty({ place: moved })
      })
    },

    /** The party that was there is on no map. */
    async deleteMap(id: string): Promise<void> {
      await db.transaction('rw', db.maps, db.settings, async () => {
        await db.maps.delete(id)
        const { place } = await settings.getWorldParty()
        if (place?.mapId === id) await settings.updateWorldParty({ place: null })
      })
    },
  }
}
