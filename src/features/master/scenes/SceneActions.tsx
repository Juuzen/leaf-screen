import { Copy, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { library } from '@/app/library/library'
import { isEncounter, MAX_SCENE_NAME, type Scene } from '@/domain'
import { Button } from '@/shared/ui/Button'

import { scenePath } from '../shell/sections'
import { DeleteSceneDialog } from './DeleteSceneDialog'

type Props = { scene: Scene; onDeleted: () => void }

/** Duplicate and delete, for scenes and encounters alike. A copy opens in its own editor. */
export function SceneActions({ scene, onDeleted }: Props) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [deleting, setDeleting] = useState(false)
  const duplicate = async () => {
    const name = t('scenes.copyName', { name: scene.name }).slice(0, MAX_SCENE_NAME)
    const copy = await library.duplicateScene(scene.id, name)
    if (copy) void navigate(`${scenePath(copy.id)}?new=1`)
  }
  return (
    <>
      <Button variant="ghost" onClick={() => void duplicate()}>
        <Copy className="h-4 w-4" aria-hidden="true" />
        {t(isEncounter(scene) ? 'encounters.duplicate' : 'scenes.duplicate')}
      </Button>
      <Button variant="danger-outline" onClick={() => setDeleting(true)}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        {t(isEncounter(scene) ? 'encounters.delete' : 'scenes.deleteAction')}
      </Button>
      {deleting && (
        <DeleteSceneDialog scene={scene} onDeleted={onDeleted} onClose={() => setDeleting(false)} />
      )}
    </>
  )
}
