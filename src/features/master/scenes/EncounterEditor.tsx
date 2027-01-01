import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSoundSettings } from '@/app/library/assetHooks'
import { useShowDefaults, useUnits } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import {
  DEFAULT_SHOW_DEFAULTS,
  EncounterSchema,
  resetLayout,
  type Encounter,
  type SceneLayout,
  type Unit,
  type UnitId,
} from '@/domain'

import { SELECT } from '../action/pickers'
import { AssetPicker } from '../assets/AssetPicker'
import { AudioSection } from '../audio/AudioSection'
import { IntroField } from '../audio/IntroField'
import { EffectsPickList } from '../effects/EffectsPickList'
import { useAutosave } from '../library/useAutosave'
import { OutcomeCards } from '../outcomes/OutcomeCards'
import { previewBattle } from './layout/previewBattle'
import { SceneLayoutEditor } from './layout/SceneLayoutEditor'
import { EditorHeader } from './EditorHeader'
import { EditorSection, EmptyNote } from './EditorSection'
import { EditorTabs } from './EditorTabs'
import { EnemyRow } from './EnemyRow'
import { LabelsField } from './LabelsField'
import { LayoutSection } from './LayoutSection'
import { PICTURE_FADE_CHOICES } from './secondsChoices'
import { SecondsSelect } from './SecondsSelect'
import { BattleInProgressNote, SendEncounterButton } from './SendEncounterButton'
import { TransitionPreview } from './TransitionPreview'
import { TransitionSelect } from './TransitionSelect'

type Props = {
  scene: Encounter
  autoFocusName?: boolean
}

/** Editor for one prepared encounter. Saves by itself once it has a name. */
export function EncounterEditor({ scene, autoFocusName }: Props) {
  const { t } = useTranslation()
  const defaults = useShowDefaults() ?? DEFAULT_SHOW_DEFAULTS
  const sounds = useSoundSettings()
  const bestiaryRows = useUnits('enemy')
  const bestiary = useMemo(() => bestiaryRows ?? [], [bestiaryRows])
  const [draft, setDraft] = useState(() => ({
    name: scene.name,
    labels: scene.labels,
    enemies: scene.enemies,
    backgroundAssetId: scene.backgroundAssetId,
    audio: scene.audio,
    intro: scene.intro,
    effects: scene.effects,
    transition: scene.transition,
    layout: scene.layout,
    fadeSeconds: scene.fadeSeconds,
    outcomes: scene.outcomes,
  }))
  const [tab, setTab] = useState<
    'fighters' | 'layout' | 'setting' | 'effects' | 'audio' | 'outcomes'
  >('fighters')
  const [editingLayout, setEditingLayout] = useState(false)
  const set = (changes: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...changes }))
  // A file deleted from the library is cleared here too.
  const background = scene.backgroundAssetId
  const [seenBackground, setSeenBackground] = useState(background)
  if (seenBackground !== background) {
    setSeenBackground(background)
    set({ backgroundAssetId: background })
  }

  const parsed = EncounterSchema.safeParse({ ...scene, ...draft, updatedAt: 0 })
  const status = useAutosave(parsed.success ? parsed.data : null, library.saveScene)
  const addable = bestiary.filter((u) => !draft.enemies.some((e) => e.unitId === u.id))
  const enemyCount = draft.enemies.reduce((sum, e) => sum + e.count, 0)
  const units = useMemo(() => new Map<UnitId, Unit>(bestiary.map((u) => [u.id, u])), [bestiary])
  const setLayout = (layout: SceneLayout) => set({ layout })
  const preview = useCallback(
    (layout: SceneLayout) => previewBattle({ ...draft, layout }, units),
    [draft, units],
  )
  const entering = useMemo(() => previewBattle(draft, units), [draft, units])
  const entrance = draft.transition ?? defaults.transition

  const fighters = (
    <EditorSection
      title={t('scenes.sections.enemies')}
      hint={t('scenes.enemies.hint')}
      action={
        addable.length > 0 && (
          <div className="w-60 max-w-full">
            <select
              aria-label={t('scenes.enemies.add')}
              className={SELECT}
              value=""
              onChange={(e) =>
                e.target.value &&
                set({ enemies: [...draft.enemies, { unitId: e.target.value, count: 1 }] })
              }
            >
              <option value="">{t('scenes.enemies.choose')}</option>
              {addable.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.tag ? `${u.name} (${u.tag})` : u.name}
                </option>
              ))}
            </select>
          </div>
        )
      }
    >
      {draft.enemies.length === 0 ? (
        <EmptyNote>{t('scenes.enemies.none')}</EmptyNote>
      ) : (
        <ul className="flex flex-col gap-2">
          {draft.enemies.map((row) => (
            <EnemyRow
              key={row.unitId}
              row={row}
              unit={units.get(row.unitId)}
              onChange={(count) =>
                set({
                  enemies: draft.enemies.map((e) =>
                    e.unitId === row.unitId ? { ...e, count } : e,
                  ),
                })
              }
              onRemove={() =>
                set({ enemies: draft.enemies.filter((e) => e.unitId !== row.unitId) })
              }
            />
          ))}
        </ul>
      )}
      {bestiary.length === 0 && (
        <p className="text-sm text-muted">{t('scenes.enemies.noBestiary')}</p>
      )}
    </EditorSection>
  )

  const setting = (
    <div className="grid items-start gap-8 @4xl:grid-cols-2">
      <EditorSection
        title={t('sceneEditor.background')}
        hint={t('scenes.ambience.backgroundHint')}
        boxed
      >
        <AssetPicker
          role="background"
          size="lg"
          label={t('sceneEditor.picture')}
          value={draft.backgroundAssetId}
          onChange={(backgroundAssetId) => set({ backgroundAssetId })}
        />
      </EditorSection>
      <EditorSection title={t('sceneEditor.entrance')} hint={t('sceneEditor.transitionHint')} boxed>
        <div className="flex flex-wrap gap-4">
          <SecondsSelect
            label={t('sceneEditor.transition')}
            value={draft.fadeSeconds}
            onChange={(fadeSeconds) => set({ fadeSeconds })}
            choices={PICTURE_FADE_CHOICES}
            zeroLabel={t('sceneEditor.cut')}
            defaultSeconds={defaults.fadeSeconds}
            className="max-w-xs flex-1 basis-52"
          />
          <TransitionSelect
            label={t('ambience.transition')}
            value={draft.transition}
            defaultValue={defaults.transition}
            onChange={(transition) => set({ transition })}
            className="max-w-xs flex-1 basis-52"
          />
        </div>
        <TransitionPreview
          battle={entering}
          transition={entrance === 'none' ? null : entrance}
          fadeSeconds={draft.fadeSeconds ?? defaults.fadeSeconds}
        />
      </EditorSection>
    </div>
  )

  return (
    <article aria-label={scene.name} className="flex min-w-0 flex-col gap-6">
      <EditorHeader
        scene={scene}
        name={draft.name}
        onName={(name) => set({ name })}
        autoFocus={autoFocusName}
        status={status}
        note={t('scenes.enemyCount', { count: enemyCount })}
        command={parsed.success && <SendEncounterButton scene={parsed.data} />}
      />
      <LabelsField value={draft.labels} onChange={(labels) => set({ labels })} />
      <BattleInProgressNote besides={scene.id} />

      <EditorTabs
        label={t('sceneEditor.tabs.labelBattle')}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'fighters', label: t('sceneEditor.tabs.fighters'), content: fighters },
          {
            key: 'layout',
            label: t('sceneEditor.tabs.layout'),
            content: (
              <EditorSection title={t('scenes.sections.layout')} boxed>
                <LayoutSection
                  scene={draft}
                  units={units}
                  onOpen={() => setEditingLayout(true)}
                  onReset={() => setLayout(resetLayout(draft.layout))}
                />
              </EditorSection>
            ),
          },
          { key: 'setting', label: t('scenes.sections.ambience'), content: setting },
          {
            key: 'effects',
            label: t('sceneEditor.tabs.effects'),
            content: (
              <EffectsPickList effects={draft.effects} onChange={(effects) => set({ effects })} />
            ),
          },
          {
            key: 'audio',
            label: t('sceneEditor.tabs.audio'),
            content: (
              <>
                <IntroField
                  intro={draft.intro}
                  defaultFade={defaults.musicFadeSeconds}
                  onChange={(intro) => set({ intro })}
                />
                <AudioSection
                  audio={draft.audio}
                  defaultFade={defaults.musicFadeSeconds}
                  onChange={(audio) => set({ audio })}
                />
              </>
            ),
          },
          {
            key: 'outcomes',
            label: t('sceneEditor.tabs.outcomes'),
            content: (
              <>
                <p className="max-w-prose text-sm text-muted">{t('outcome.settings.ownIntro')}</p>
                <OutcomeCards
                  value={draft.outcomes}
                  general={{ outcomes: defaults.outcomes, music: sounds.outcomes }}
                  onChange={(outcomes) => set({ outcomes })}
                />
              </>
            ),
          },
        ]}
      />

      {editingLayout && (
        <SceneLayoutEditor
          name={draft.name}
          layout={draft.layout}
          preview={preview}
          saveStatus={status}
          onChange={setLayout}
          onClose={() => setEditingLayout(false)}
        />
      )}
    </article>
  )
}
