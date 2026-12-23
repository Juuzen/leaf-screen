import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { library } from '@/app/library/library'
import { isEncounter, MAX_SCENE_NAME, type Area, type Scene } from '@/domain'
import { Menu } from '@/shared/ui/Menu'

import { scenePath } from '../shell/sections'
import { useRegia } from './regiaStore'

/** What can be done with a scene or an encounter without opening it. A copy is selected. */
export function SceneMenu({ scene, areas }: { scene: Scene; areas: Area[] }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const select = useRegia((s) => s.select)
  const encounter = isEncounter(scene)
  const others = areas.filter((a) => a.id !== scene.areaId)

  const duplicate = async () => {
    const name = t('scenes.copyName', { name: scene.name }).slice(0, MAX_SCENE_NAME)
    const copy = await library.duplicateScene(scene.id, name)
    if (copy) select(copy.id)
  }

  return (
    <Menu
      label={t('stage.scenes.actions', { name: scene.name })}
      triggerClassName="inline-flex h-7 w-7 items-center justify-center rounded-md bg-slate-950/80 text-slate-200 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-indigo-400 aria-expanded:bg-slate-800"
      items={[
        {
          label: t(encounter ? 'encounters.edit' : 'scenes.edit'),
          onSelect: () => {
            select(scene.id)
            void navigate(scenePath(scene.id))
          },
        },
        {
          label: t('stage.scenes.move'),
          disabled: others.length === 0,
          items: others.map((area) => ({
            label: area.name,
            // At the end of that area: the library clamps the index.
            onSelect: () => void library.moveScene(scene.id, area.id, Number.MAX_SAFE_INTEGER),
          })),
        },
        {
          label: t(encounter ? 'encounters.duplicate' : 'scenes.duplicate'),
          onSelect: () => void duplicate(),
        },
        {
          label: t(encounter ? 'encounters.delete' : 'scenes.deleteAction'),
          danger: true,
          items: [
            {
              label: t('library.delete.confirm', { name: scene.name }),
              danger: true,
              onSelect: () => void library.deleteScene(scene.id),
            },
            { label: t('library.delete.cancel'), onSelect: () => {} },
          ],
        },
      ]}
    />
  )
}
