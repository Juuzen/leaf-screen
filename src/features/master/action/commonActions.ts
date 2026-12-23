import type { Ability } from '@/domain'

/** What anybody can do on their turn, besides their abilities: done in one click, no target. */
export const COMMON_ACTIONS = ['guard', 'objective', 'study', 'equipment'] as const

/** Hindering has a target and a status to choose: it goes through the composer. */
export const hinderAbility = (name: string): Ability => ({
  id: 'common-hinder',
  name,
  effect: null,
  soundAssetId: null,
  type: null,
  kind: null,
  statuses: [],
  element: null,
  iterations: null,
  text: '',
  check: null,
  target: '',
  duration: '',
  rules: null,
  mpCostHint: null,
  amountHint: null,
})
