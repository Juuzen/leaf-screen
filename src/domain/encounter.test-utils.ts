import { SILENT_PLAN } from './audio'
import type { BattleCommand } from './commands'
import { DEFAULT_OUTCOMES } from './outcome'

type StartEncounter = Extract<BattleCommand, { type: 'START_ENCOUNTER' }>

/** "Manda in onda" of an encounter with nobody and nothing in it, but for the given changes. */
export const startEncounterCommand = (changes: Partial<StartEncounter> = {}): StartEncounter => ({
  type: 'START_ENCOUNTER',
  encounterId: 'agguato',
  name: 'Agguato',
  backgroundAssetId: null,
  audio: SILENT_PLAN,
  fadeSeconds: null,
  outcomes: DEFAULT_OUTCOMES,
  combatants: [],
  ...changes,
})
