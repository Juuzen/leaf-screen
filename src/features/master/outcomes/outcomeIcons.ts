import { DoorOpen, PenLine, Skull, Trophy, type LucideIcon } from 'lucide-react'

import type { OutcomeKind } from '@/domain'

export const OUTCOME_ICONS: Record<OutcomeKind, LucideIcon> = {
  victory: Trophy,
  defeat: Skull,
  flee: DoorOpen,
  custom: PenLine,
}
