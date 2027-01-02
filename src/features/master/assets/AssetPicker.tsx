import { Library, Pause, Play, Search, Upload, X } from 'lucide-react'
import { useId, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useAssetMeta, useAssets } from '@/app/library/assetHooks'
import { ROLE_KINDS, type AssetMeta, type AssetRole } from '@/domain'
import { Button } from '@/shared/ui/Button'
import { Popover } from '@/shared/ui/Popover'

import { AssetThumb } from './AssetThumb'
import { useAudioPreview } from './audioPreview'
import { ACCEPT, uploadAsset, type UploadProblem } from './uploadAsset'
import { useUploadMessage } from './uploadMessage'

const LABEL = 'text-xs font-medium tracking-wide text-muted uppercase'

/** ▶ / ❚❚ for a track or sound, on the GM's own speakers. */
export function PreviewButton({ asset }: { asset: Pick<AssetMeta, 'id' | 'name'> }) {
  const { t } = useTranslation()
  const playing = useAudioPreview((s) => s.playingId === asset.id)
  const toggle = useAudioPreview((s) => s.toggle)
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-pressed={playing}
      aria-label={playing ? t('assets.stop') : t('assets.play', { name: asset.name })}
      title={playing ? t('assets.stop') : t('assets.play', { name: asset.name })}
      onClick={() => toggle(asset.id)}
    >
      {playing ? (
        <Pause className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Play className="h-4 w-4" aria-hidden="true" />
      )}
    </Button>
  )
}

/** Library files of one shelf, searchable; picking one closes the panel. */
export function LibraryChooser({
  role,
  use = 'music',
  imagesOnly = false,
  value,
  full = false,
  empty,
  onPick,
}: {
  role: AssetRole
  /** On the music shelf: music, or ambient sounds. */
  use?: 'music' | 'ambient'
  /** Videos of the shelf are left out. */
  imagesOnly?: boolean
  /** The file chosen, or all of them where there may be more. */
  value: string | null | readonly string[]
  /** No room for others: only those chosen can be pressed. */
  full?: boolean
  /** What to say when the shelf is empty. */
  empty?: string
  onPick: (id: string) => void
}) {
  const { t } = useTranslation()
  const shelf = useAssets(role)
  const assets = shelf?.filter(
    (a) => (role !== 'music' || a.track[use]) && (!imagesOnly || a.kind === 'image'),
  )
  const [query, setQuery] = useState('')
  const visual = !ROLE_KINDS[role].includes('audio')
  if (!assets) return null
  const wanted = query.trim().toLowerCase()
  const shown = assets.filter((a) =>
    [a.name, ...a.track.tags].some((text) => text.toLowerCase().includes(wanted)),
  )

  return (
    <div className="flex flex-col gap-3">
      {assets.length > 6 && (
        <label className="flex items-center gap-2 rounded-md bg-field px-3 ring-1 ring-edge focus-within:ring-focus">
          <Search className="h-4 w-4 text-muted" aria-hidden="true" />
          <input
            type="search"
            aria-label={t('assets.search')}
            placeholder={t('assets.search')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-9 w-full bg-transparent text-sm text-ink focus:outline-none"
          />
        </label>
      )}
      {assets.length === 0 ? (
        <p className="text-sm text-muted">{empty ?? t('assets.emptyShelf')}</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted">{t('assets.noMatch')}</p>
      ) : (
        <ul
          className={`grid max-h-72 gap-2 overflow-y-auto p-px pr-1 ${visual ? 'grid-cols-3' : 'grid-cols-1'}`}
        >
          {shown.map((asset) => {
            const selected = [value].flat().includes(asset.id)
            return (
              <li key={asset.id} className="flex items-center gap-1">
                <button
                  type="button"
                  aria-pressed={selected}
                  disabled={full && !selected}
                  onClick={() => onPick(asset.id)}
                  className={`flex w-full min-w-0 items-center gap-2 rounded-md p-1.5 text-left text-sm ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-40 ${
                    visual ? 'flex-col' : ''
                  } ${selected ? 'bg-command/20 ring-accent' : 'ring-edge hover:bg-raised'}`}
                >
                  {visual && (
                    <span className="flex aspect-square w-full items-center justify-center overflow-hidden rounded bg-well">
                      <AssetThumb assetId={asset.id} fallback={asset.kind} />
                    </span>
                  )}
                  <span className="w-full truncate text-ink-soft">{asset.name}</span>
                </button>
                {!visual && <PreviewButton asset={asset} />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

type Props = {
  role: AssetRole
  label: string
  value: string | null
  onChange: (assetId: string | null) => void
  /**
   * sm: a single row, for dense editors (e.g. an ability's sound). lg: a 16:9 picture, for a
   * section about this file alone, whose title stands for the label.
   */
  size?: 'md' | 'sm' | 'lg'
  /** false when a file is required (e.g. a custom effect's video): it can be replaced only. */
  removable?: boolean
  /** Videos of the shelf are left out. */
  imagesOnly?: boolean
  /** What else can be done with the file, under its commands. */
  children?: ReactNode
}

/**
 * Chooses a file for a sheet, a scene or a setting: upload a new one (it goes to the shared
 * library and can be reused anywhere), pick one already there, or remove it.
 */
export function AssetPicker({
  role,
  label,
  value,
  onChange,
  size = 'md',
  removable = true,
  imagesOnly = false,
  children,
}: Props) {
  const { t } = useTranslation()
  const labelId = useId()
  const input = useRef<HTMLInputElement>(null)
  const meta = useAssetMeta(value)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<UploadProblem | null>(null)
  const [dragging, setDragging] = useState(false)
  const message = useUploadMessage()
  const audio = ROLE_KINDS[role].includes('audio')
  /** The shelf that takes the same files: that of the art holds images alone. */
  const accepted = imagesOnly ? 'art' : role

  const upload = async (file: File | undefined) => {
    if (!file) return
    if (imagesOnly && file.type.startsWith('video/')) {
      setProblem('wrongShelf')
      return
    }
    setBusy(true)
    setProblem(null)
    const result = await uploadAsset(file, role)
    setBusy(false)
    if (result.asset) onChange(result.asset.id)
    else setProblem(result.problem)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    void upload(e.dataTransfer.files[0])
  }

  const name = value === null ? t('assets.none') : (meta?.name ?? t('assets.missing'))
  const large = size === 'lg'
  const thumbSize = { sm: 'h-12 w-12', md: 'h-28 w-28', lg: 'aspect-video w-56 max-w-full' }[size]

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-1.5">
      <span id={labelId} className={large ? 'sr-only' : LABEL}>
        {label}
      </span>
      <div
        className={`flex items-center rounded-lg transition-colors ${large ? 'flex-wrap gap-x-5 gap-y-4' : 'gap-3'} ${dragging ? 'bg-command/15 ring-2 ring-focus' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        {!audio && (
          <div
            className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-well/60 ${
              value ? 'ring-1 ring-edge' : 'border border-dashed border-edge'
            } ${thumbSize}`}
          >
            <AssetThumb assetId={value} fallback={ROLE_KINDS[role][0]} />
          </div>
        )}
        <div className={`flex min-w-0 flex-col ${large ? 'flex-1 basis-60 gap-3' : 'gap-1.5'}`}>
          <span
            className={`truncate ${large && value ? 'text-base font-medium' : 'text-sm'} ${value ? 'text-ink' : 'text-muted'}`}
            data-testid="asset-name"
          >
            {busy ? t('assets.uploading') : large && value === null ? t('assets.dropHere') : name}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={input}
              type="file"
              accept={ACCEPT[accepted]}
              className="sr-only"
              tabIndex={-1}
              aria-label={`${label}: ${t('assets.upload')}`}
              onChange={(e) => {
                void upload(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <Button size="sm" disabled={busy} onClick={() => input.current?.click()}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              {t('assets.upload')}
            </Button>
            <Popover
              label={t('assets.pickerTitle', { label })}
              title={t('assets.choose')}
              align="start"
              panelClassName="w-[min(24rem,calc(100vw-2rem))]"
              triggerClassName="control relief inline-flex h-8 shrink-0 items-center justify-center gap-1.5 bg-raised px-2.5 text-sm font-medium text-ink ring-1 ring-stroke hover:bg-hover focus-visible:outline-muted aria-expanded:bg-hover"
              trigger={
                <>
                  <Library className="h-4 w-4" aria-hidden="true" />
                  {t('assets.choose')}
                </>
              }
            >
              {(close) => (
                <LibraryChooser
                  role={role}
                  imagesOnly={imagesOnly}
                  value={value}
                  onPick={(id) => {
                    onChange(id)
                    close()
                  }}
                />
              )}
            </Popover>
            {audio && value && meta && <PreviewButton asset={meta} />}
            {value && removable && (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`${label}: ${t('assets.remove')}`}
                title={t('assets.remove')}
                onClick={() => onChange(null)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                {large && t('assets.remove')}
              </Button>
            )}
          </div>
          {children}
        </div>
      </div>
      {problem && (
        <p role="alert" className="text-sm text-danger-ink">
          {message(problem, accepted)}
        </p>
      )}
    </div>
  )
}
