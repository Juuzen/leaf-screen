import {
  BookOpenText,
  ChartPie,
  Clapperboard,
  Film,
  Info,
  Map as MapIcon,
  Music,
  Settings,
  Skull,
  Sparkles,
  Swords,
  Type,
  Users,
  type LucideIcon,
} from 'lucide-react'

export type SectionId =
  | 'stage'
  | 'battle'
  | 'encounters'
  | 'party'
  | 'enemies'
  | 'effects'
  | 'clocks'
  | 'maps'
  | 'audio'
  | 'video'
  | 'fonts'
  | 'settings'
  | 'about'
export type SectionGroup = 'live' | 'prep' | 'library' | 'system'

export type Section = { id: SectionId; group: SectionGroup; icon: LucideIcon }

/**
 * Sidebar order. Split by time: live (the scenes on air, the
 * battle), preparation, library, and the app itself (settings, about).
 */
export const SECTIONS: readonly Section[] = [
  { id: 'stage', group: 'live', icon: Clapperboard },
  { id: 'battle', group: 'live', icon: Swords },
  { id: 'maps', group: 'prep', icon: MapIcon },
  { id: 'encounters', group: 'prep', icon: BookOpenText },
  { id: 'party', group: 'prep', icon: Users },
  { id: 'enemies', group: 'prep', icon: Skull },
  { id: 'effects', group: 'prep', icon: Sparkles },
  { id: 'clocks', group: 'prep', icon: ChartPie },
  { id: 'audio', group: 'library', icon: Music },
  { id: 'video', group: 'library', icon: Film },
  { id: 'fonts', group: 'library', icon: Type },
  { id: 'settings', group: 'system', icon: Settings },
  { id: 'about', group: 'system', icon: Info },
]

/**
 * The sections reached with Alt+1…9, then Alt+0, in this order. There are ten digits: the maps
 * and the clocks, which open from the Regia too, and the page about the app have none.
 */
export const NUMBERED_SECTIONS = SECTIONS.filter(
  ({ id }) => id !== 'maps' && id !== 'clocks' && id !== 'about',
)

/** The digit that opens a section with Alt, if it has one. */
export const sectionDigit = (id: SectionId): number | null => {
  const index = NUMBERED_SECTIONS.findIndex((section) => section.id === id)
  return index === -1 ? null : (index + 1) % 10
}

export const SECTION_GROUPS: readonly SectionGroup[] = ['live', 'prep', 'library', 'system']

export const sectionPath = (id: SectionId) => `/master/${id}`

/** The editor of one scene (narrative or battle), reached from the Regia. */
export const scenePath = (sceneId: string) => `/master/scenes/${sceneId}`

export const mapPath = (mapId: string) => `/master/maps/${mapId}`

export const effectPath = (effectId: string) => `/master/effects/${effectId}`
