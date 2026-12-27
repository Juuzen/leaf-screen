import { Plus } from 'lucide-react'

import type { AssetId, AssetRole } from '@/domain'
import { Button } from '@/shared/ui/Button'
import { Popover } from '@/shared/ui/Popover'

import { LibraryChooser } from './AssetPicker'
import { UploadButton } from './UploadButton'

/** A button that adds a file to something: one of the library's, or a new one. */
export function AddAsset({
  role,
  use = 'music',
  label,
  disabled,
  onAdd,
}: {
  role: AssetRole
  /** On the music shelf: as music, or as an ambient sound. */
  use?: 'music' | 'ambient'
  label: string
  disabled?: boolean
  onAdd: (assetId: AssetId) => void
}) {
  if (disabled) {
    return (
      <Button size="sm" disabled>
        <Plus className="h-4 w-4" aria-hidden="true" />
        {label}
      </Button>
    )
  }
  return (
    <Popover
      label={label}
      align="start"
      panelClassName="w-[min(24rem,calc(100vw-2rem))]"
      triggerClassName="control relief inline-flex h-8 shrink-0 items-center justify-center gap-1.5 bg-raised px-2.5 text-sm font-medium text-ink ring-1 ring-stroke hover:bg-hover focus-visible:outline-muted aria-expanded:bg-hover"
      trigger={
        <>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {label}
        </>
      }
    >
      {(close) => {
        const add = (id: AssetId) => {
          onAdd(id)
          close()
        }
        return (
          <div className="flex flex-col gap-3">
            <LibraryChooser role={role} use={use} value={null} onPick={add} />
            <UploadButton
              role={role}
              use={use}
              label={label}
              onUploaded={(asset) => add(asset.id)}
            />
          </div>
        )
      }}
    </Popover>
  )
}
