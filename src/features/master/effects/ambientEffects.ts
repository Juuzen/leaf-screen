import { useTranslation } from 'react-i18next'

import { useAssets } from '@/app/library/assetHooks'
import {
  AMBIENT_EFFECTS,
  ambientAssetId,
  ambientAssetRef,
  ambientName,
  ambientRef,
  type AmbientEffectName,
  type AmbientRef,
} from '@/domain'

const KINDS = ['weather', 'nature', 'fire', 'light'] as const
const KIND_OF: Record<AmbientEffectName, (typeof KINDS)[number]> = {
  rain: 'weather',
  storm: 'weather',
  lightning: 'weather',
  snow: 'weather',
  blizzard: 'weather',
  fog: 'weather',
  clouds: 'weather',
  leaves: 'nature',
  blossoms: 'nature',
  fireflies: 'nature',
  dust: 'nature',
  embers: 'fire',
  torch: 'fire',
  rays: 'light',
  aurora: 'light',
  stars: 'light',
  vignette: 'light',
}

/** Every effect a scene can have, by kind (the GM's videos last), and their names. */
export function useAmbientEffects() {
  const { t } = useTranslation()
  const videos = useAssets('overlay') ?? []
  const nameOf = (ref: AmbientRef) => {
    const name = ambientName(ref)
    if (name) return t(`ambience.names.${name}`)
    return videos.find((v) => v.id === ambientAssetId(ref))?.name ?? t('assets.missing')
  }
  const groups = [
    ...KINDS.map((kind) => ({
      kind,
      refs: AMBIENT_EFFECTS.filter((name) => KIND_OF[name] === kind).map(ambientRef),
    })),
    {
      kind: 'videos' as const,
      refs: videos
        .toSorted((a, b) => a.name.localeCompare(b.name))
        .map((v) => ambientAssetRef(v.id)),
    },
  ]
  return { groups, nameOf }
}
