import { Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { AssetMeta, AssetRole } from '@/domain'
import { Button } from '@/shared/ui/Button'

import { ACCEPT, uploadAsset, type UploadProblem } from './uploadAsset'
import { useUploadMessage } from './uploadMessage'

/** Uploads a new file to a shelf of the library, and hands it over. */
export function UploadButton({
  role,
  use = 'music',
  label,
  disabled = false,
  onUploaded,
}: {
  role: AssetRole
  /** On the music shelf: as music, or as an ambient sound. */
  use?: 'music' | 'ambient'
  /** What the file is for, to tell one upload from another. */
  label: string
  disabled?: boolean
  onUploaded: (asset: AssetMeta) => void
}) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<UploadProblem | null>(null)
  const message = useUploadMessage()

  return (
    <>
      <input
        ref={input}
        type="file"
        accept={ACCEPT[role]}
        className="sr-only"
        tabIndex={-1}
        aria-label={`${label}: ${t('assets.upload')}`}
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          setBusy(true)
          const track =
            role === 'music' ? { music: use === 'music', ambient: use === 'ambient' } : undefined
          const result = await uploadAsset(file, role, track)
          setBusy(false)
          setProblem(result.problem)
          if (result.asset) onUploaded(result.asset)
        }}
      />
      <Button size="sm" disabled={busy || disabled} onClick={() => input.current?.click()}>
        <Upload className="h-4 w-4" aria-hidden="true" />
        {busy ? t('assets.uploading') : t('assets.upload')}
      </Button>
      {problem && (
        <p role="alert" className="text-sm text-danger-ink">
          {message(problem, role)}
        </p>
      )}
    </>
  )
}
