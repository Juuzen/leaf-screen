import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { LiveRest } from '@/domain'

import { PlainBanner } from '../effects/OutcomeBanner'
import { REDUCED_MOTION_MAX_SECONDS } from './program'

/** The message alone leaves as the banner of an ended battle does. */
const MESSAGE_EXIT_SECONDS = 0.4

function Rest({ rest }: { rest: LiveRest }) {
  const { t } = useTranslation()
  const reducedMotion = useReducedMotion() ?? false
  const short = (seconds: number) =>
    reducedMotion ? Math.min(seconds, REDUCED_MOTION_MAX_SECONDS) : seconds
  const { fade } = rest
  const fadeIn = short(fade?.inSeconds ?? 0)
  // A screen opened halfway joins the fade where it is, or finds it over.
  const [from] = useState(() =>
    fadeIn > 0 ? Math.min((Date.now() - rest.startedAt) / 1000 / fadeIn, 1) : 1,
  )
  return (
    <motion.div
      // Isolated: the banner's own z-index must not lift it over the blackout.
      className={`pointer-events-none absolute inset-0 isolate ${fade ? 'bg-black' : ''}`}
      data-testid={fade ? 'rest-black' : 'rest-message'}
      initial={{ opacity: from }}
      animate={{ opacity: 1, transition: { duration: fadeIn * (1 - from), ease: 'linear' } }}
      exit={{
        opacity: 0,
        transition: { duration: short(fade?.outSeconds ?? MESSAGE_EXIT_SECONDS), ease: 'linear' },
      }}
    >
      {rest.message && (
        <div role="status">
          <PlainBanner text={t('rest.message')} />
        </div>
      )}
    </motion.div>
  )
}

/** The rest of the party, over the scene: to black and back, or only a message. */
export function RestLayer({ rest }: { rest: LiveRest | null }) {
  return <AnimatePresence>{rest && <Rest key={rest.startedAt} rest={rest} />}</AnimatePresence>
}
