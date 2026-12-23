import { Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { AssetMeta } from '@/domain'
import { Button } from '@/shared/ui/Button'
import { TextField } from '@/shared/ui/fields'

import { ACCEPT, baseName, uploadAsset, type UploadProblem } from '../assets/uploadAsset'
import { useUploadMessage } from '../assets/uploadMessage'

/** The file just picked, looping as it will over a scene; the squares show where it is clear. */
function VideoPreview({ file }: { file: File }) {
  const { t } = useTranslation()
  const video = useRef<HTMLVideoElement>(null)
  const [unreadable, setUnreadable] = useState(false)

  useEffect(() => {
    const el = video.current
    if (!el) return
    const url = URL.createObjectURL(file)
    el.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  if (unreadable) {
    return <p className="text-sm text-amber-300">{t('ambience.newEffect.noPreview')}</p>
  }
  return (
    <video
      ref={video}
      aria-label={t('ambience.newEffect.preview')}
      autoPlay
      loop
      muted
      playsInline
      onError={() => setUnreadable(true)}
      className="aspect-video w-64 max-w-full rounded-md bg-[repeating-conic-gradient(#1e293b_0_25%,#334155_0_50%)] bg-size-[16px_16px] object-contain ring-1 ring-slate-700"
    />
  )
}

/** Uploads an ambient effect to the library, under a name of the GM's choice. */
export function NewEffectDialog({
  onSaved,
  onClose,
}: {
  onSaved: (asset: AssetMeta) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<UploadProblem | null>(null)
  const message = useUploadMessage()

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  const save = async () => {
    if (!file) return
    setBusy(true)
    const result = await uploadAsset(file, 'overlay', undefined, name)
    setBusy(false)
    setProblem(result.problem)
    if (!result.asset) return
    onSaved(result.asset)
    dialog.current?.close()
  }

  return (
    <dialog
      ref={dialog}
      aria-label={t('ambience.newEffect.title')}
      onClose={onClose}
      onCancel={(e) => busy && e.preventDefault()}
      className="m-auto w-[min(34rem,95vw)] rounded-xl border border-slate-700 bg-slate-950 text-slate-100 backdrop:bg-black/60"
    >
      <form
        className="flex flex-col gap-5 p-5"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <h2 className="font-display text-xl font-bold tracking-wide">
          {t('ambience.newEffect.title')}
        </h2>
        <div className="flex flex-col gap-2">
          <input
            ref={input}
            type="file"
            accept={ACCEPT.overlay}
            className="sr-only"
            tabIndex={-1}
            aria-label={t('ambience.newEffect.file')}
            onChange={(e) => {
              const picked = e.target.files?.[0]
              e.target.value = ''
              if (!picked) return
              // A name already written by the GM stays.
              if (name.trim() === '' || (file && name === baseName(file.name)))
                setName(baseName(picked.name))
              setFile(picked)
              setProblem(null)
            }}
          />
          <div className="flex min-w-0 items-center gap-3">
            <Button autoFocus onClick={() => input.current?.click()}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              {t('ambience.newEffect.file')}
            </Button>
            <span className="truncate text-sm text-slate-300">{file?.name}</span>
          </div>
          <p className="text-sm text-slate-400">{t('ambience.newEffect.fileHint')}</p>
          {file && (
            <VideoPreview key={`${file.name}:${file.size}:${file.lastModified}`} file={file} />
          )}
        </div>
        <TextField
          label={t('ambience.newEffect.name')}
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
        />
        {problem && (
          <p role="alert" className="text-sm text-rose-300">
            {message(problem, 'overlay')}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={busy} onClick={() => dialog.current?.close()}>
            {t('ambience.newEffect.cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={!file || busy}>
            {busy ? t('assets.uploading') : t('ambience.newEffect.save')}
          </Button>
        </div>
      </form>
    </dialog>
  )
}
