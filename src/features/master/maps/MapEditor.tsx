import { ArrowLeft, Map as MapIcon, Trash2 } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'

import { useShowDefaults } from '@/app/library/hooks'
import { useAssetUrl } from '@/app/assets/assetResolver'
import { library } from '@/app/library/library'
import { useShowStore } from '@/app/store'
import {
  BLOCKED_CELL,
  cellsOf,
  DEFAULT_SHOW_DEFAULTS,
  MAX_MAP_DESCRIPTION,
  MAX_MAP_NAME,
  markCells,
  paintCells,
  resolveFog,
  WHOLE_MAP,
  withGrid,
  withPicture,
  type CellKey,
  type FogMark,
  type MapCells,
  type MapCellValue,
  type MapGrid,
  type MapText,
  type WorldMap,
} from '@/domain'
import { Button } from '@/shared/ui/Button'
import { TextAreaField, TextField } from '@/shared/ui/fields'

import { AssetPicker } from '../assets/AssetPicker'
import { AudioSection } from '../audio/AudioSection'
import { SaveIndicator } from '../library/SaveIndicator'
import { useAutosave } from '../library/useAutosave'
import { EditorTabs } from '../scenes/EditorTabs'
import { sectionPath } from '../shell/sections'
import { sendMap } from '../stage/mapStage'
import { useRegia } from '../stage/regiaStore'
import { CellName } from './CellName'
import { DeleteMapDialog } from './DeleteMapDialog'
import { FogTab } from './FogTab'
import { GridTab } from './GridTab'
import { LevelsTab } from './LevelsTab'
import { MapPad } from './MapPad'
import { PartyPanel } from './PartyPanel'
import { SendMapButton } from './SendMapButton'
import { LABEL } from './styles'
import { TextsTab } from './TextsTab'
import { usePartyOn } from './usePartyOn'

/** A file whose size the browser could not read. */
const UNKNOWN_SIZE = { width: 1920, height: 1080 }

export function MapEditorTopBar({ children }: { children?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <Link
        to={sectionPath('maps')}
        className="control inline-flex h-9 items-center gap-1.5 px-2 text-sm text-soft hover:bg-raised hover:text-ink-strong focus-visible:outline-focus"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t('maps.back')}
      </Link>
      <h2
        id="map-editor-title"
        className="flex items-center gap-2 font-heading text-2xl font-bold tracking-wide"
      >
        <MapIcon className="h-5 w-5 text-accent-ink" aria-hidden="true" />
        {t('maps.title')}
      </h2>
      <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>
    </header>
  )
}

/**
 * A map of the world: its picture, the grid over it, how dangerous each cell is, its sound.
 * Saves by itself. What the players see of it is chosen in the Regia.
 */
export function MapEditor({ map, autoFocusName }: { map: WorldMap; autoFocusName?: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const defaults = useShowDefaults() ?? DEFAULT_SHOW_DEFAULTS
  const [draft, setDraft] = useState(() => {
    const { name, description, picture, grid, cells, tints, tintLowest, texts, audio } = map
    const { showFog, fog, marks, visited } = map
    return {
      ...{ name, description, picture, grid, cells, tints, tintLowest, texts, audio },
      ...{ showFog, fog, marks, visited },
    }
  })
  const set = (changes: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...changes }))
  /** As last painted, while grids are tried: each is laid on this, so trying loses nothing. */
  const [painted, setPainted] = useState<({ grid: MapGrid } & MapCells) | null>(null)
  const [tab, setTab] = useState<'details' | 'grid' | 'levels' | 'fog' | 'texts' | 'audio'>(
    map.picture ? 'levels' : 'details',
  )
  const [brush, setBrush] = useState<MapCellValue>(2)
  const [fogBrush, setFogBrush] = useState<FogMark | null>('open')
  const [view, setView] = useState(WHOLE_MAP)
  const [textId, setTextId] = useState(map.texts[0]?.id ?? null)
  const [placing, setPlacing] = useState(false)
  const { party, moveParty } = usePartyOn(map.id)
  const [deleting, setDeleting] = useState(false)
  const onAir = useShowStore((s) => s.show.map?.mapId === map.id)

  // A picture deleted from the library is cleared here too.
  const [hadPicture, setHadPicture] = useState(map.picture !== null)
  if (hadPicture !== (map.picture !== null)) {
    setHadPicture(!hadPicture)
    if (!map.picture) set({ picture: null })
  }

  const missing = draft.name.trim() === ''
  const status = useAutosave(missing ? null : draft, (d) => library.updateMap(map.id, d))

  const { picture, grid, cells, marks, visited } = draft
  const pictureUrl = useAssetUrl(picture?.assetId ?? null)
  const all = useMemo(
    () => (picture ? cellsOf(grid, picture).map((cell) => cell.key) : []),
    [grid, picture],
  )
  const onMap = useMemo(() => new Set(all), [all])
  const counts = useMemo(() => {
    const found = Array.from({ length: BLOCKED_CELL + 1 }, () => 0)
    for (const key of all) found[cells[key] ?? 0]!++
    return found
  }, [all, cells])

  const changeGrid = (changes: Partial<MapGrid>) => {
    const from = painted ?? { grid, cells, marks, visited }
    setPainted(from)
    set(withGrid({ ...from, picture }, { ...grid, ...changes }))
  }
  const painting = tab === 'levels' || tab === 'fog'
  const paint = (keys: CellKey[]) => {
    const inside = keys.filter((key) => onMap.has(key))
    setDraft((d) =>
      tab === 'fog'
        ? { ...d, marks: markCells(d.marks, inside, fogBrush) }
        : { ...d, cells: paintCells(d.cells, inside, brush) },
    )
    setPainted(null)
  }
  const changeText = (id: string, changes: Partial<MapText>) =>
    setDraft((d) => ({
      ...d,
      texts: d.texts.map((text) => (text.id === id ? { ...text, ...changes } : text)),
    }))
  const changePicture = async (assetId: string | null) => {
    const asset = assetId ? await library.getAsset(assetId) : null
    const next = assetId && {
      assetId,
      width: asset?.width || UNKNOWN_SIZE.width,
      height: asset?.height || UNKNOWN_SIZE.height,
    }
    setDraft((d) => ({ ...d, ...withPicture(d, next || null) }))
    setPainted(null)
    setView(WHOLE_MAP)
  }

  return (
    <section aria-labelledby="map-editor-title" className="flex flex-col gap-6">
      <MapEditorTopBar>
        <Button variant="danger-outline" onClick={() => setDeleting(true)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {t('maps.delete')}
        </Button>
        <SendMapButton
          map={{ id: map.id, picture }}
          onSend={() => {
            useRegia.getState().openMap(map.id)
            sendMap(map.id)
            void navigate(sectionPath('stage'))
          }}
        />
      </MapEditorTopBar>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <TextField
            label={t('maps.name')}
            placeholder={t('maps.namePlaceholder')}
            value={draft.name}
            maxLength={MAX_MAP_NAME}
            autoFocus={autoFocusName}
            onFocus={(e) => autoFocusName && e.currentTarget.select()}
            onChange={(e) => set({ name: e.target.value })}
            aria-invalid={missing || undefined}
            className="min-w-[min(16rem,100%)] flex-1 [&_input]:h-12 [&_input]:font-display [&_input]:text-xl [&_input]:font-semibold"
          />
          {/* As wide as "Saving…", so the name does not resize while typing. */}
          <div className="flex min-h-12 min-w-28 items-center">
            <SaveIndicator status={status} />
          </div>
        </div>
        {missing && <p className="text-xs text-danger-ink">{t('maps.nameMissing')}</p>}
        {onAir && <p className="text-sm text-muted">{t('sceneEditor.liveHint')}</p>}
      </div>

      <div className="grid items-start gap-6 @4xl:grid-cols-[minmax(0,1fr)_22rem] @4xl:[&_[role=tab]]:px-1.5">
        {picture ? (
          // In the shape of its picture, all in the window with what is above and under it.
          <div
            className="mx-auto w-full @4xl:sticky @4xl:top-22"
            style={{
              maxWidth: `calc(max(18rem, 100dvh - 20rem) * ${picture.width / picture.height})`,
            }}
          >
            <MapPad
              name={draft.name}
              picture={picture}
              map={draft}
              showGrid
              showLevels={tab === 'levels'}
              view={view}
              onView={setView}
              frame={picture}
              onPaint={painting ? paint : undefined}
              texts={tab === 'levels' ? [] : draft.texts}
              textHandles={
                tab === 'texts'
                  ? { selectedId: textId, onSelect: setTextId, onMove: changeText }
                  : undefined
              }
              fog={tab === 'fog' ? resolveFog(draft, party) : null}
              marks={tab === 'fog' ? marks : undefined}
              party={party}
              travel={null}
              onPick={
                placing
                  ? (place) => {
                      moveParty(place)
                      setPlacing(false)
                    }
                  : undefined
              }
            >
              {(hovered) =>
                hovered !== null && tab === 'levels' ? (
                  <CellName value={hovered} map={draft} />
                ) : (
                  <>
                    {t('maps.cells', { count: all.length })}.{' '}
                    {t(painting ? 'maps.paintHint' : 'maps.panHint')}
                  </>
                )
              }
            </MapPad>
          </div>
        ) : (
          <p className="flex aspect-4/3 max-h-[60dvh] items-center justify-center rounded-lg border border-dashed border-edge px-6 text-center text-sm text-muted">
            {t('maps.editor.noPicture')}
          </p>
        )}

        <EditorTabs
          label={t('maps.editor.tabs.label')}
          value={tab}
          onChange={(next) => {
            setTab(next)
            setPlacing(false)
          }}
          tabs={[
            {
              key: 'details',
              label: t('maps.editor.tabs.details'),
              content: (
                <div className="flex flex-col gap-5">
                  <AssetPicker
                    role="background"
                    imagesOnly
                    label={t('maps.editor.picture')}
                    value={picture?.assetId ?? null}
                    onChange={(assetId) => void changePicture(assetId)}
                  >
                    {picture && (
                      <span className="text-sm text-muted tabular-nums">
                        {t('maps.editor.pictureSize', picture)}
                      </span>
                    )}
                  </AssetPicker>
                  <TextAreaField
                    label={t('maps.editor.description')}
                    hint={t('maps.editor.descriptionHint')}
                    rows={6}
                    maxLength={MAX_MAP_DESCRIPTION}
                    value={draft.description}
                    onValueChange={(description) => set({ description })}
                  />
                  {picture && (
                    <div className="flex flex-col gap-1.5">
                      <h3 className={LABEL}>{t('maps.party.title')}</h3>
                      <PartyPanel mapId={map.id} placing={placing} onPlacing={setPlacing} />
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: 'grid',
              label: t('maps.editor.tabs.grid'),
              content: (
                <GridTab grid={grid} picture={picture ?? UNKNOWN_SIZE} onChange={changeGrid} />
              ),
            },
            {
              key: 'levels',
              label: t('maps.editor.tabs.levels'),
              content: (
                <LevelsTab
                  brush={brush}
                  onBrush={setBrush}
                  counts={counts}
                  look={draft}
                  onLook={set}
                />
              ),
            },
            {
              key: 'fog',
              label: t('maps.editor.tabs.fog'),
              hidden: !picture,
              content: (
                <FogTab
                  map={draft}
                  onChange={(changes) => {
                    set(changes)
                    if (changes.visited) setPainted(null)
                  }}
                  pictureUrl={pictureUrl}
                  shown={tab === 'fog'}
                  here={party !== null}
                  brush={fogBrush}
                  onBrush={setFogBrush}
                />
              ),
            },
            {
              key: 'texts',
              label: t('maps.editor.tabs.texts'),
              hidden: !picture,
              content: picture && (
                <TextsTab
                  texts={draft.texts}
                  selectedId={textId}
                  onSelect={setTextId}
                  onChange={changeText}
                  onTexts={(texts) => set({ texts })}
                  picture={picture}
                  view={view}
                />
              ),
            },
            {
              key: 'audio',
              label: t('maps.editor.tabs.audio'),
              content: (
                <>
                  <p className="text-sm text-soft">{t('maps.editor.audioHint')}</p>
                  <AudioSection
                    audio={draft.audio}
                    defaultFade={defaults.musicFadeSeconds}
                    onChange={(audio) => set({ audio })}
                  />
                </>
              ),
            },
          ]}
        />
      </div>

      {deleting && (
        <DeleteMapDialog
          map={map}
          onDeleted={() => void navigate(sectionPath('maps'))}
          onClose={() => setDeleting(false)}
        />
      )}
    </section>
  )
}
