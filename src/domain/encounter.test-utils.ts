import { SILENT_PLAN } from './audio'
import type { BattleCommand } from './commands'

type StartEncounter = Extract<BattleCommand, { type: 'START_ENCOUNTER' }>

/** "Manda in onda" of an encounter with nobody and nothing in it, but for the given changes. */
export const startEncounterCommand = (changes: Partial<StartEncounter> = {}): StartEncounter => ({
  type: 'START_ENCOUNTER',
  encounterId: 'agguato',
  name: 'Agguato',
  backgroundAssetId: null,
  audio: SILENT_PLAN,
  fadeSeconds: null,
  outcomeSeconds: 10,
  combatants: [],
  ...changes,
})
