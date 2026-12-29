import { Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { library } from '@/app/library/library'
import { isEncounter, type Scene } from '@/domain'
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog'

type Props = { scene: Scene; onDeleted?: () => void; onClose: () => void }

/** Asks before a scene or an encounter is deleted. On air, it stays on the player screen as it was. */
export function DeleteSceneDialog({ scene, onDeleted, onClose }: Props) {
  const { t } = useTranslation()
  return (
    <ConfirmDialog
      title={t('scenes.deleteTitle', { name: scene.name })}
      text={t('scenes.deleteText')}
      confirm={
        <>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {t(isEncounter(scene) ? 'encounters.delete' : 'scenes.deleteAction')}
        </>
      }
      cancel={t('library.delete.cancel')}
      onConfirm={() => void library.deleteScene(scene.id).then(onDeleted)}
      onClose={onClose}
    />
  )
}
