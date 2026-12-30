import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { library } from '@/app/library/library'
import {
  DEFAULT_SCENE_SPRITE,
  partyLayoutKey,
  type LayoutKey,
  type SceneLayout,
  type Unit,
} from '@/domain'

import { previewBattle } from '../scenes/layout/previewBattle'
import { SceneLayoutEditor } from '../scenes/layout/SceneLayoutEditor'
import { useAutosave } from './useAutosave'

const formationIn = (layout: SceneLayout, unit: Unit) =>
  layout[partyLayoutKey(unit.id)] ?? DEFAULT_SCENE_SPRITE

/**
 * Where the party stands in every encounter: the live preview without enemies. Who is hidden
 * leaves the preview only, and the automatic formation closes up as it would without them.
 */
export function PartyLayoutEditor({ party, onClose }: { party: Unit[]; onClose: () => void }) {
  const { t } = useTranslation()
  const [layout, setLayout] = useState<SceneLayout>(() =>
    Object.fromEntries(party.map((u) => [partyLayoutKey(u.id), u.formation])),
  )
  const [hidden, setHidden] = useState<ReadonlySet<LayoutKey>>(new Set())

  const status = useAutosave(layout, (next) =>
    library.saveFormations(Object.fromEntries(party.map((u) => [u.id, formationIn(next, u)]))),
  )
  const preview = useCallback(
    (shown: SceneLayout) =>
      previewBattle(
        { name: '', enemies: [], backgroundAssetId: null, layout: {} },
        new Map(party.map((u) => [u.id, { ...u, formation: formationIn(shown, u) }])),
        party.map((u) => u.id).filter((id) => !hidden.has(partyLayoutKey(id))),
      ),
    [party, hidden],
  )

  return (
    <SceneLayoutEditor
      name={t('library.formation.open')}
      layout={layout}
      preview={preview}
      members={party.map((u) => {
        const key = partyLayoutKey(u.id)
        return { key, name: u.name, hidden: hidden.has(key) }
      })}
      onToggleMember={(key) =>
        setHidden((was) => {
          const next = new Set(was)
          if (!next.delete(key)) next.add(key)
          return next
        })
      }
      saveStatus={status}
      onChange={setLayout}
      onClose={onClose}
    />
  )
}
