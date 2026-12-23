import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'

import { useAsset } from '@/app/assets/assetResolver'
import { ambientAssetId, ambientName, type SceneEffect } from '@/domain'
import { AmbientEffect } from '@/effects'

import { BackgroundMedia } from '../scene/BackgroundMedia'

/** A change of opacity on an effect already on. */
const OPACITY_SECONDS = 0.3

/** The GM's own effect: a looping video with transparency. */
function VideoEffect({ assetId }: { assetId: string }) {
  const asset = useAsset(assetId)
  return asset?.kind === 'video' ? <BackgroundMedia asset={asset} /> : null
}

/** When and how long effects come and go: together with the picture, or on their own. */
export type AmbienceTiming = { seconds: number; delay: number }

function EffectOnAir({
  effect: { effect, opacity },
  level,
  timing,
}: {
  effect: SceneEffect
  /** Above those with a lower one. */
  level: number
  timing: AmbienceTiming
}) {
  const [entered, setEntered] = useState(false)
  const name = ambientName(effect)
  const assetId = ambientAssetId(effect)
  return (
    <motion.div
      data-testid={`effect-${effect}`}
      className="absolute inset-0"
      style={{ zIndex: level }}
      initial={{ opacity: 0 }}
      animate={{ opacity: opacity / 100 }}
      exit="gone"
      variants={{
        gone: ({ seconds, delay }: AmbienceTiming) => ({
          opacity: 0,
          transition: { duration: seconds, delay, ease: 'linear' },
        }),
      }}
      transition={
        entered
          ? { duration: OPACITY_SECONDS }
          : { duration: timing.seconds, delay: timing.delay, ease: 'linear' }
      }
      onAnimationComplete={() => setEntered(true)}
    >
      {name && <AmbientEffect name={name} />}
      {assetId && <VideoEffect assetId={assetId} />}
    </motion.div>
  )
}

/**
 * Rain, fog, embers… over the picture. It lives above the crossfade between scenes: an effect
 * that both have goes on without a break. The last effect is in front.
 */
export function AmbienceLayer({
  effects,
  timing,
}: {
  effects: readonly SceneEffect[]
  timing: AmbienceTiming
}) {
  // Always in the same order in the document: a video moved within it would stop.
  const drawn = effects
    .map((effect, level) => ({ effect, level }))
    .toSorted((a, b) => (a.effect.effect < b.effect.effect ? -1 : 1))
  return (
    <div className="pointer-events-none absolute inset-0 isolate" data-testid="ambience">
      <AnimatePresence custom={timing} initial={false}>
        {drawn.map(({ effect, level }) => (
          <EffectOnAir key={effect.effect} effect={effect} level={level} timing={timing} />
        ))}
      </AnimatePresence>
    </div>
  )
}
