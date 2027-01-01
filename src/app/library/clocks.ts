import { clampSuccesses, ClockSchema, type Clock, type NewClock } from '@/domain'
import type { LibraryDb } from '@/infra/library/libraryDb'

import { validClocks } from './rows'

const byAge = (a: Clock, b: Clock) => a.createdAt - b.createdAt || a.name.localeCompare(b.name)

/** The clocks of the campaign, and those of its scenes and encounters. */
export function createClockLibrary(db: LibraryDb, now: () => number) {
  const read = async (id: string) => validClocks([await db.clocks.get(id)].filter(Boolean))[0]
  return {
    /** Every clock, the oldest first. */
    async listClocks(): Promise<Clock[]> {
      return validClocks(await db.clocks.toArray()).sort(byAge)
    },

    /** The clocks of the campaign, and of a scene or encounter (null = none). */
    async listClocksFor(sceneId: string | null): Promise<Clock[]> {
      const clocks = await this.listClocks()
      return clocks.filter((c) => c.sceneId === null || c.sceneId === sceneId)
    },

    async addClock(clock: NewClock): Promise<Clock> {
      const time = now()
      const row = { ...clock, id: crypto.randomUUID(), createdAt: time, updatedAt: time }
      const parsed = ClockSchema.parse(row)
      await db.clocks.add(parsed)
      return parsed
    },

    /**
     * Changes what the GM wrote, or where the clock belongs. The successes reached are the ones
     * in the library, whatever the caller knew, and never more than the total.
     */
    async editClock(id: string, changes: Partial<Omit<NewClock, 'done'>>): Promise<void> {
      await db.transaction('rw', db.clocks, async () => {
        const clock = await read(id)
        if (!clock) return
        const next = { ...clock, ...changes, updatedAt: now() }
        await db.clocks.put(
          ClockSchema.parse({ ...next, done: clampSuccesses(next.done, next.total) }),
        )
      })
    },

    /** Adds successes, or takes them away; null when nothing changes. */
    async stepClock(id: string, delta: number): Promise<{ clock: Clock; was: number } | null> {
      return db.transaction('rw', db.clocks, async () => {
        const before = await read(id)
        if (!before) return null
        const done = clampSuccesses(before.done + delta, before.total)
        if (done === before.done) return null
        const clock = { ...before, done, updatedAt: now() }
        await db.clocks.put(clock)
        return { clock, was: before.done }
      })
    },

    async deleteClock(id: string): Promise<void> {
      await db.clocks.delete(id)
    },

    /** The clocks of a scene or encounter that is over. */
    async deleteClocksOf(sceneId: string): Promise<void> {
      await db.clocks.where('sceneId').equals(sceneId).delete()
    },
  }
}
