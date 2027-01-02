import { Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { library } from '@/app/library/library'
import type { WorldMap } from '@/domain'
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog'

type Props = { map: WorldMap; onDeleted?: () => void; onClose: () => void }

/** Asks before a map is deleted. Open, it stays on the player screen as it was. */
export function DeleteMapDialog({ map, onDeleted, onClose }: Props) {
  const { t } = useTranslation()
  return (
    <ConfirmDialog
      title={t('maps.deleteTitle', { name: map.name })}
      text={t('maps.deleteText')}
      confirm={
        <>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {t('maps.delete')}
        </>
      }
      cancel={t('library.delete.cancel')}
      onConfirm={() => void library.deleteMap(map.id).then(onDeleted)}
      onClose={onClose}
    />
  )
}
