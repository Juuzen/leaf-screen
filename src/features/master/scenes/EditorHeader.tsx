import { ArrowLeft, Clapperboard, Swords } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'

import { useAreas } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { isEncounter, MAX_SCENE_NAME, type Scene } from '@/domain'
import { TextField } from '@/shared/ui/fields'

import { SELECT } from '../action/pickers'
import { SaveIndicator } from '../library/SaveIndicator'
import type { SaveStatus } from '../library/useAutosave'
import { sectionPath } from '../shell/sections'
import { NO_AREA } from '../stage/regiaModel'
import { useRegia } from '../stage/regiaStore'
import { SceneActions } from './SceneActions'

/** Which area the scene belongs to; changing it moves the scene to the end of that area. */
function AreaSelect({ scene }: { scene: Scene }) {
  const { t } = useTranslation()
  const id = useId()
  const areas = useAreas()
  const reveal = useRegia((s) => s.reveal)
  if (!areas) return null
  return (
    <div className="flex w-56 max-w-full flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium tracking-wide text-muted uppercase">
        {t('sceneEditor.area')}
      </label>
      <select
        id={id}
        className={`${SELECT} h-12!`}
        value={scene.areaId ?? NO_AREA}
        onChange={(e) => {
          const areaId = e.target.value
          void library
            .moveScene(scene.id, areaId === NO_AREA ? null : areaId, Number.MAX_SAFE_INTEGER)
            .then(() => reveal(areaId, scene.id))
        }}
      >
        <option value={NO_AREA}>{t('stage.areas.none')}</option>
        {areas.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </div>
  )
}

/** The way back, what is being edited and, on the right, what can be done with it. */
export function EditorTopBar({ scene, children }: { scene: Scene | null; children?: ReactNode }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const reveal = useRegia((s) => s.reveal)
  const encounter = scene !== null && isEncounter(scene)
  // An encounter goes back to its own section, a scene to the Regia with it selected.
  const home = sectionPath(encounter ? 'encounters' : 'stage')
  const Icon = encounter ? Swords : Clapperboard
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <Link
        to={home}
        onClick={() => scene && reveal(scene.areaId ?? NO_AREA, scene.id)}
        className="control inline-flex h-9 items-center gap-1.5 px-2 text-sm text-soft hover:bg-raised hover:text-ink-strong focus-visible:outline-focus"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t(encounter ? 'encounters.back' : 'sceneEditor.back')}
      </Link>
      <h2
        id="scene-editor-title"
        className="flex items-center gap-2 font-heading text-2xl font-bold tracking-wide"
      >
        <Icon className="h-5 w-5 text-accent-ink" aria-hidden="true" />
        {t(encounter ? 'sceneEditor.titleBattle' : 'sceneEditor.titleNarrative')}
      </h2>
      {scene && (
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <SceneActions scene={scene} onDeleted={() => void navigate(home)} />
          {children}
        </div>
      )}
    </header>
  )
}

type Props = {
  scene: Scene
  name: string
  onName: (name: string) => void
  autoFocus?: boolean
  status: SaveStatus
  /** A line under the name. */
  note?: string | false
  /** Sends it on air: the last command of the top bar. */
  command: ReactNode
  /** What else, after the save status. */
  children?: ReactNode
}

/** Commands, name, area and save status of a scene or an encounter, above its tabs. */
export function EditorHeader({
  scene,
  name,
  onName,
  autoFocus,
  status,
  note,
  command,
  children,
}: Props) {
  const { t } = useTranslation()
  const encounter = isEncounter(scene)
  const missing = name.trim() === ''
  return (
    <>
      <EditorTopBar scene={scene}>{command}</EditorTopBar>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <TextField
            label={t(encounter ? 'scenes.fields.name' : 'sceneEditor.name')}
            placeholder={t(
              encounter ? 'scenes.fields.namePlaceholder' : 'sceneEditor.namePlaceholder',
            )}
            value={name}
            maxLength={MAX_SCENE_NAME}
            autoFocus={autoFocus}
            onFocus={(e) => autoFocus && e.currentTarget.select()}
            onChange={(e) => onName(e.target.value)}
            aria-invalid={missing || undefined}
            className="min-w-[min(16rem,100%)] flex-1 [&_input]:h-12 [&_input]:font-display [&_input]:text-xl [&_input]:font-semibold"
          />
          <AreaSelect scene={scene} />
          <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-2">
            {/* As wide as "Saving…", so the name does not resize while typing. */}
            <div className="flex min-w-28">
              <SaveIndicator status={status} />
            </div>
            {children}
          </div>
        </div>
        {missing && <p className="text-xs text-danger-ink">{t('scenes.errors.name')}</p>}
        {note && <p className="text-sm text-muted tabular-nums">{note}</p>}
      </div>
    </>
  )
}
