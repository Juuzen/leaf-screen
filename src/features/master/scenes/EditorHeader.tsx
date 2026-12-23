import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { MAX_SCENE_NAME } from '@/domain'
import { TextField } from '@/shared/ui/fields'

import { SaveIndicator } from '../library/SaveIndicator'
import type { SaveStatus } from '../library/useAutosave'

type Props = {
  label: string
  placeholder: string
  name: string
  onName: (name: string) => void
  autoFocus?: boolean
  status: SaveStatus
  /** A line under the name. */
  note?: string | false
  /** The editor's commands, reachable from every tab. */
  children: ReactNode
}

/** Name, save status and commands of a scene or an encounter, above its tabs. */
export function EditorHeader({
  label,
  placeholder,
  name,
  onName,
  autoFocus,
  status,
  note,
  children,
}: Props) {
  const { t } = useTranslation()
  const missing = name.trim() === ''
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <TextField
          label={label}
          placeholder={placeholder}
          value={name}
          maxLength={MAX_SCENE_NAME}
          autoFocus={autoFocus}
          onFocus={(e) => autoFocus && e.currentTarget.select()}
          onChange={(e) => onName(e.target.value)}
          aria-invalid={missing || undefined}
          className="[&_input]:font-display min-w-[min(16rem,100%)] flex-1 [&_input]:h-12 [&_input]:text-xl [&_input]:font-semibold"
        />
        <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-2">
          {/* As wide as "Saving…", so the name does not resize while typing. */}
          <div className="flex min-w-28">
            <SaveIndicator status={status} />
          </div>
          {children}
        </div>
      </div>
      {missing && <p className="text-xs text-rose-300">{t('scenes.errors.name')}</p>}
      {note && <p className="text-sm text-slate-400 tabular-nums">{note}</p>}
    </div>
  )
}
