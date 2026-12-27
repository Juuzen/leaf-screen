import { FileUp, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { library } from '@/app/library/library'
import {
  CreatureFileError,
  parseCreature,
  type CreatureProblem,
} from '@/app/library/transfer/creatureFile'
import type { Unit } from '@/domain'
import { Button } from '@/shared/ui/Button'

export type ImportReport = {
  created: Unit[]
  refused: { file: string; problem: CreatureProblem | 'unknown' }[]
}

/** Creatures from JSON files to enemy sheets, always new ones. A bad file stops no other. */
export function CreatureImport({ onDone }: { onDone: (report: ImportReport) => void }) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const read = async (files: File[]) => {
    if (files.length === 0) return
    setBusy(true)
    const report: ImportReport = { created: [], refused: [] }
    for (const file of files) {
      try {
        const unit = parseCreature(await file.text(), {
          newId: () => crypto.randomUUID(),
          untitled: t('library.create.enemy'),
        })
        report.created.push(await library.saveUnit(unit))
      } catch (error) {
        const known = error instanceof CreatureFileError
        if (!known) console.error('Could not import creature', error)
        report.refused.push({ file: file.name, problem: known ? error.problem : 'unknown' })
      }
    }
    setBusy(false)
    onDone(report)
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        accept=".json,application/json"
        className="sr-only"
        tabIndex={-1}
        aria-label={t('library.import.action')}
        onChange={(e) => {
          void read([...(e.target.files ?? [])])
          e.target.value = ''
        }}
      />
      <Button disabled={busy} onClick={() => input.current?.click()}>
        <FileUp className="h-4 w-4" aria-hidden="true" />
        {t('library.import.action')}
      </Button>
    </>
  )
}

/** Which sheets an import made, and why some files made none. */
export function ImportOutcome({ report, onClose }: { report: ImportReport; onClose: () => void }) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <div
      role="status"
      aria-labelledby={id}
      className="flex items-start justify-between gap-4 rounded-lg bg-panel p-4 ring-1 ring-edge"
    >
      <div className="flex min-w-0 flex-col gap-1 text-sm">
        <p id={id} className="font-semibold text-ink">
          {t('library.import.title')}
        </p>
        {report.created.length > 0 && (
          <p className="text-success-ink">
            {t('library.import.created', {
              count: report.created.length,
              names: report.created.map((u) => u.name).join(', '),
            })}
          </p>
        )}
        {report.refused.map(({ file, problem }, index) => (
          <p key={`${file}-${index}`} className="break-words text-danger-ink">
            {t(`library.import.refused.${problem}`, { file })}
          </p>
        ))}
      </div>
      <Button variant="ghost" size="sm" aria-label={t('library.import.close')} onClick={onClose}>
        <X className="h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
  )
}
