import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'

import { useAssetUrl } from '@/app/assets/assetResolver'
import type { Combatant, TurnSlot } from '@/domain'
import { Cursor } from '@/shared/ui/Cursor'

import { useCondition } from '../choreography/choreoStore'
import { TURN_GAP } from './hudLayout'
import { PlaceholderPortrait } from './PlaceholderPortrait'

const SIDE_COLOURS = {
  ally: 'bg-side-ally text-side-ally-ink ring-side-ally-ink/70',
  enemy: 'bg-side-enemy text-side-enemy-ink ring-side-enemy-ink/70',
}

/** Who took a turn: the sprite, from the head down. */
function Face({ combatant }: { combatant: Combatant }) {
  const sprite = useAssetUrl(combatant.spriteAssetId)
  const portrait = useAssetUrl(combatant.portraitAssetId)
  const image = sprite ?? portrait
  const ko = useCondition(combatant) === 'ko'
  return (
    <span className={`absolute inset-0 ${ko ? 'brightness-50 grayscale' : ''}`}>
      {image ? (
        <img
          src={image}
          alt=""
          draggable={false}
          className={`h-full w-full object-cover object-top ${combatant.flipSprite && sprite ? '-scale-x-100' : ''}`}
        />
      ) : (
        <PlaceholderPortrait name={combatant.name} side={combatant.side} />
      )}
    </span>
  )
}

type Props = {
  slots: readonly TurnSlot[]
  combatants: readonly Combatant[]
  /** Side of each place, in px. */
  size: number
}

/**
 * The places of a round, in order: the sprite of who has acted, the letter of the side for the
 * turns to come, the cursor on the one that acts now.
 */
export function TurnTrack({ slots, combatants, size }: Props) {
  const { t } = useTranslation()
  const reducedMotion = useReducedMotion() ?? false
  const now = slots.findIndex((slot) => slot.id === null)

  const label = ({ side, id }: TurnSlot, i: number) => {
    if (id === null) {
      return i === now
        ? t(`display.turns.now.${side}`)
        : t(side === 'ally' ? 'display.party' : 'display.enemies')
    }
    const name = combatants.find((c) => c.id === id)?.name
    return name ? t('display.turns.taken', { name }) : t('display.turns.takenByNobody')
  }

  return (
    <ol
      aria-label={t('display.turns.title')}
      className="flex flex-wrap justify-center"
      style={{ columnGap: TURN_GAP, rowGap: size / 3 }}
    >
      {slots.map((slot, i) => {
        const who = combatants.find((c) => c.id === slot.id)
        return (
          <li
            // A place is known by its position: what is in it changes.
            key={i}
            aria-label={label(slot, i)}
            aria-current={i === now ? 'step' : undefined}
            className="relative shrink-0"
            style={{ width: size, height: size }}
          >
            <span
              className={`absolute inset-0 flex items-center justify-center overflow-hidden rounded-lg ${SIDE_COLOURS[slot.side]} ${
                i === now ? 'ring-4 ring-window-frame!' : 'ring-2'
              }`}
            >
              <span
                className={`font-display leading-none font-bold ${i === now ? 'text-window-strong' : ''}`}
                style={{ fontSize: size / 2 }}
              >
                {t(`display.turns.letter.${slot.side}`)}
              </span>
              <AnimatePresence initial={false}>
                {who && (
                  <motion.span
                    key={who.id}
                    className="absolute inset-0"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: reducedMotion ? 0 : 0.22, ease: 'easeOut' }}
                  >
                    <Face combatant={who} />
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
            {i === now && (
              <span
                className="absolute bottom-full left-1/2 -translate-x-1/2 rotate-90"
                style={{ height: size * 0.31 }}
              >
                <Cursor className="h-full" />
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
