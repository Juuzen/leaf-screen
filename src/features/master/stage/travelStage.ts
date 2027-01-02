import { approveTravel, beginTravel, resumeTravel, tellTravel } from '@/app/show/travel'
import type { TravelOutcome } from '@/domain'

import { lookAtParty } from './mapStage'

/** The players see it first, then the GM looks there too. */
const then = (step: Promise<unknown>) =>
  void step
    .then(lookAtParty)
    .catch((error: unknown) => console.error('Could not go on with the journey', error))

export const begin = () => then(beginTravel())
export const approve = () => then(approveTravel())
export const tell = (outcome: TravelOutcome) => then(tellTravel(outcome))
export const resume = () => then(resumeTravel())
