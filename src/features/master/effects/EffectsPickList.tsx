import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  Plus,
  type LucideIcon,
} from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useAssets } from '@/app/library/assetHooks'
import {
  AMBIENT_EFFECTS,
  ambientAssetId,
  ambientAssetRef,
  ambientName,
  ambientRef,
  setEffect,
  type AmbientEffectName,
  type AmbientRef,
  type SceneEffect,
} from '@/domain'
import { Button } from '@/shared/ui/Button'
import { Slider } from '@/shared/ui/fields'

import { EditorSection } from '../scenes/EditorSection'
import { moveItems, type Move } from './moveItems'
import { NewEffectDialog } from './NewEffectDialog'

const KINDS = ['weather', 'nature', 'fire', 'light'] as const
const KIND_OF: Record<AmbientEffectName, (typeof KINDS)[number]> = {
  rain: 'weather',
  storm: 'weather',
  lightning: 'weather',
  snow: 'weather',
  blizzard: 'weather',
  fog: 'weather',
  clouds: 'weather',
  leaves: 'nature',
  blossoms: 'nature',
  fireflies: 'nature',
  dust: 'nature',
  embers: 'fire',
  torch: 'fire',
  rays: 'light',
  aurora: 'light',
  stars: 'light',
  vignette: 'light',
}

const MOVES: [Move, LucideIcon][] = [
  ['top', ArrowUpToLine],
  ['up', ArrowUp],
  ['down', ArrowDown],
  ['bottom', ArrowDownToLine],
]

type Props = {
  /** As stored and drawn: the last one is in front. */
  effects: SceneEffect[]
  onChange: (effects: SceneEffect[]) => void
}

/**
 * The section of a scene's effects, picked from a list of all of them into the list of its own, which
 * reads from the front to the back.
 */
export function EffectsPickList({ effects, onChange }: Props) {
  const { t } = useTranslation()
  const videos = useAssets('overlay') ?? []
  const [toAdd, setToAdd] = useState<AmbientRef[]>([])
  const [uploading, setUploading] = useState(false)
  const [marked, setMarked] = useState<AmbientRef[]>([])

  const refs = effects.map((e) => e.effect).toReversed()
  const nameOf = (ref: AmbientRef) => {
    const name = ambientName(ref)
    if (name) return t(`ambience.names.${name}`)
    return videos.find((v) => v.id === ambientAssetId(ref))?.name ?? t('assets.missing')
  }
  const groups = [
    ...KINDS.map((kind) => ({
      kind,
      refs: AMBIENT_EFFECTS.filter((name) => KIND_OF[name] === kind).map(ambientRef),
    })),
    {
      kind: 'videos' as const,
      refs: videos
        .toSorted((a, b) => a.name.localeCompare(b.name))
        .map((v) => ambientAssetRef(v.id)),
    },
  ]
    .map((g) => ({ ...g, refs: g.refs.filter((ref) => !refs.includes(ref)) }))
    .filter((g) => g.refs.length > 0)

  /** New ones go behind those already there. */
  const add = (added: AmbientRef[]) => {
    const fresh = added.filter((ref) => !refs.includes(ref))
    if (fresh.length === 0) return
    onChange([...fresh.toReversed().map((effect) => ({ effect, opacity: 100 })), ...effects])
    setToAdd([])
    setMarked(fresh)
  }
  const remove = (removed: AmbientRef[]) => {
    onChange(effects.filter((e) => !removed.includes(e.effect)))
    setMarked([])
    setToAdd(removed)
  }
  const move = (to: Move) => {
    const byRef = new Map(effects.map((e) => [e.effect, e]))
    onChange(
      moveItems(refs, new Set(marked), to)
        .toReversed()
        .flatMap((ref) => byRef.get(ref) ?? []),
    )
  }
  // The scene may lose an effect from outside (its video deleted from the library).
  const chosen = marked.filter((ref) => refs.includes(ref))
  const only = chosen.length === 1 ? effects.find((e) => e.effect === chosen[0]) : undefined

  return (
    <EditorSection
      title={t('ambience.title')}
      hint={t('ambience.hint')}
      action={
        <Button size="sm" onClick={() => setUploading(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('ambience.newEffect.open')}
        </Button>
      }
      boxed
    >
      {uploading && (
        <NewEffectDialog
          onSaved={(asset) => add([ambientAssetRef(asset.id)])}
          onClose={() => setUploading(false)}
        />
      )}
      <div className="grid gap-3 @lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto]">
        <ListBox
          label={t('ambience.available')}
          value={toAdd}
          onChange={setToAdd}
          onActivate={() => add(toAdd)}
        >
          {groups.map((group) => (
            <optgroup
              key={group.kind}
              label={t(`ambience.kinds.${group.kind}`)}
              className="text-xs font-semibold text-slate-400 not-italic"
            >
              {group.refs.map((ref) => (
                <option key={ref} value={ref} className={OPTION}>
                  {nameOf(ref)}
                </option>
              ))}
            </optgroup>
          ))}
        </ListBox>
        <div className="flex justify-center gap-2 @lg:flex-col">
          <IconButton
            label={t('ambience.add')}
            icon={ChevronRight}
            disabled={toAdd.length === 0}
            onClick={() => add(toAdd)}
          />
          <IconButton
            label={t('ambience.removeSelected')}
            icon={ChevronLeft}
            disabled={chosen.length === 0}
            onClick={() => remove(chosen)}
          />
          <IconButton
            label={t('ambience.removeAll')}
            icon={ChevronsLeft}
            disabled={refs.length === 0}
            onClick={() => remove(refs)}
          />
        </div>
        <ListBox
          label={t('ambience.on')}
          value={chosen}
          onChange={setMarked}
          onActivate={() => remove(chosen)}
        >
          {effects.toReversed().map(({ effect, opacity }, i) => (
            <option key={effect} value={effect} className={OPTION}>
              {`${i + 1}. ${nameOf(effect)}${opacity < 100 ? ` · ${opacity}%` : ''}`}
            </option>
          ))}
        </ListBox>
        <div className="flex justify-center gap-2 @lg:flex-col">
          {MOVES.map(([to, icon]) => (
            <IconButton
              key={to}
              label={t(`ambience.move.${to}`)}
              icon={icon}
              disabled={chosen.length === 0}
              onClick={() => move(to)}
            />
          ))}
        </div>
      </div>
      {only && (
        <Slider
          label={t('ambience.opacityOf', { name: nameOf(only.effect) })}
          min={1}
          max={100}
          value={only.opacity}
          format={(v) => `${v}%`}
          onChange={(opacity) => onChange(setEffect(effects, only.effect, opacity))}
          className="max-w-sm"
        />
      )}
      <p className="max-w-prose text-sm text-slate-400">{t('ambience.pickHint')}</p>
    </EditorSection>
  )
}

// Browsers force their own colours on a chosen option: a gradient and a text fill get past them.
const OPTION =
  'rounded px-2 py-1.5 text-sm font-normal text-slate-200 checked:bg-indigo-600 checked:bg-linear-to-r checked:from-indigo-600 checked:to-indigo-600 checked:[-webkit-text-fill-color:white]'

/** A native list: Shift, Ctrl, arrows and typing a name work as everywhere. */
function ListBox({
  label,
  value,
  onChange,
  onActivate,
  children,
}: {
  label: string
  value: AmbientRef[]
  onChange: (refs: AmbientRef[]) => void
  /** Double click or Enter. */
  onActivate: () => void
  children: ReactNode
}) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium tracking-wide text-slate-300">
        {label}
      </label>
      <select
        id={id}
        multiple
        value={value}
        onChange={(e) => onChange([...e.target.selectedOptions].map((o) => o.value))}
        onDoubleClick={onActivate}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          onActivate()
        }}
        className="h-72 w-full rounded-md bg-slate-950 p-1.5 [color-scheme:dark] ring-1 ring-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
      >
        {children}
      </select>
    </div>
  )
}

function IconButton({
  label,
  icon: Icon,
  disabled,
  onClick,
}: {
  label: string
  icon: LucideIcon
  disabled: boolean
  onClick: () => void
}) {
  return (
    <Button
      size="sm"
      className="w-9 px-0! @lg:first:mt-5"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </Button>
  )
}
