import { WorldMapSchema, type NewWorldMap, type WorldMap } from '@/domain'
import type { LibraryDb } from '@/infra/library/libraryDb'

import { validMaps } from './rows'

/** The maps of the world. */
export function createMapLibrary(db: LibraryDb, now: () => number) {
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

    /** Changes part of a map: the editor and the Regia each write their own, and only that. */
    async updateMap(id: string, changes: Partial<NewWorldMap>): Promise<void> {
      await db.transaction('rw', db.maps, async () => {
        const map = await this.getMap(id)
        if (map) await db.maps.put(WorldMapSchema.parse({ ...map, ...changes, updatedAt: now() }))
      })
    },

    async deleteMap(id: string): Promise<void> {
      await db.maps.delete(id)
    },
  }
}
