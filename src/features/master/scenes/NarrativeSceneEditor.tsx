import { Eye, Radio } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAssetMeta } from '@/app/library/assetHooks'
import { useShowDefaults } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { useShowStore } from '@/app/store'
import {
  DEFAULT_FRAMING,
  DEFAULT_SHOW_DEFAULTS,
  HEADING_ID,
  isResting,
  NarrativeSceneSchema,
  resolveLiveScene,
  type NarrativeScene as NarrativeSceneData,
} from '@/domain'
import { Button } from '@/shared/ui/Button'
import { Toggle } from '@/shared/ui/fields'

import { AssetPicker } from '../assets/AssetPicker'
import { AudioSection } from '../audio/AudioSection'
import { EffectsPickList } from '../effects/EffectsPickList'
import { useAutosave } from '../library/useAutosave'
import { sendScene } from '../stage/sendScene'
import { EditorHeader } from './EditorHeader'
import { EditorSection } from './EditorSection'
import { EditorTabs } from './EditorTabs'
import { FramingEditor } from './framing/FramingEditor'
import { HeadingSection } from './heading/HeadingSection'
import { ScenePreviewDialog } from './ScenePreviewDialog'
import { PICTURE_FADE_CHOICES } from './secondsChoices'
import { SecondsSelect } from './SecondsSelect'
import { TextsSection } from './texts/TextsSection'
import { TextStage } from './texts/TextStage'

type Props = {
  scene: NarrativeSceneData
  autoFocusName?: boolean
}

/**
 * A narrative scene: its name, its picture (image, animated GIF or looping video), how it
 * crossfades in, its texts and its sound. Saves by itself; the stage beside it
 * is what the players would see, and where the texts are placed.
 */
export function NarrativeSceneEditor({ scene, autoFocusName }: Props) {
  const { t } = useTranslation()
  const defaults = useShowDefaults() ?? DEFAULT_SHOW_DEFAULTS
  const [draft, setDraft] = useState(() => ({
    name: scene.name,
    media: scene.media,
    heading: scene.heading,
    fadeSeconds: scene.fadeSeconds,
    audio: scene.audio,
    effects: scene.effects,
    texts: scene.texts,
  }))
  const [textId, setTextId] = useState<string | null>(null)
  const [tab, setTab] = useState<'picture' | 'effects' | 'heading' | 'texts' | 'audio'>('picture')
  const [previewing, setPreviewing] = useState(false)
  const set = (changes: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...changes }))
  // A file deleted from the library is cleared here too.
  const file = scene.media?.assetId ?? null
  const [seenFile, setSeenFile] = useState(file)
  if (seenFile !== file) {
    setSeenFile(file)
    set({ media: scene.media })
  }
  const isVideo = useAssetMeta(draft.media?.assetId ?? null)?.kind === 'video'
  const parsed = NarrativeSceneSchema.safeParse({ ...scene, ...draft, updatedAt: 0 })
  const status = useAutosave(parsed.success ? parsed.data : null, library.saveScene)
  const preview = useMemo(
    () => resolveLiveScene({ ...scene, ...draft }, defaults),
    [scene, draft, defaults],
  )
  const onAir = useShowStore((s) => s.show.mode === 'scene' && s.show.live?.sceneId === scene.id)
  const resting = useShowStore((s) => isResting(s.show))

  /** Picking something on the stage opens its controls; the focus stays on the stage. */
  const pick = (id: string) => {
    setTab(id === HEADING_ID ? 'heading' : 'texts')
    if (id !== HEADING_ID) setTextId(id)
  }
  const text = draft.texts.find((x) => x.id === textId) ?? draft.texts[0]
  // While one is edited the others would only cover it; the other tabs show the whole scene.
  const edited = tab === 'heading' ? HEADING_ID : tab === 'texts' ? (text?.id ?? null) : undefined
  const stage = (
    <TextStage
      scene={preview}
      texts={draft.texts}
      selectedId={edited ?? null}
      only={edited}
      onSelect={pick}
      onMove={(id, position) =>
        set(
          id === HEADING_ID
            ? {
                heading: {
                  ...draft.heading,
                  place: { ...(draft.heading.place ?? defaults.heading.place), position },
                },
              }
            : { texts: draft.texts.map((x) => (x.id === id ? { ...x, position } : x)) },
        )
      }
    />
  )

  const picture = (
    <>
      <EditorSection title={t('sceneEditor.background')} hint={t('sceneEditor.pictureHint')} boxed>
        <AssetPicker
          role="background"
          size="lg"
          label={t('sceneEditor.picture')}
          value={draft.media?.assetId ?? null}
          onChange={(assetId) =>
            set({
              media: assetId
                ? {
                    assetId,
                    videoAudio: draft.media?.videoAudio ?? false,
                    framing: DEFAULT_FRAMING, // a framing suits one picture only
                  }
                : null,
            })
          }
        >
          {draft.media && (
            <FramingEditor
              sceneName={draft.name}
              media={draft.media}
              onChange={(framing) => draft.media && set({ media: { ...draft.media, framing } })}
            />
          )}
        </AssetPicker>
        {isVideo && draft.media && (
          <div className="border-t border-line pt-4">
            <Toggle
              label={t('sceneEditor.videoSound')}
              description={t('sceneEditor.videoSoundHint')}
              checked={draft.media.videoAudio}
              onChange={(videoAudio) =>
                draft.media && set({ media: { ...draft.media, videoAudio } })
              }
            />
          </div>
        )}
      </EditorSection>
      <EditorSection title={t('sceneEditor.entrance')} hint={t('sceneEditor.transitionHint')} boxed>
        <SecondsSelect
          label={t('sceneEditor.transition')}
          value={draft.fadeSeconds}
          onChange={(fadeSeconds) => set({ fadeSeconds })}
          choices={PICTURE_FADE_CHOICES}
          zeroLabel={t('sceneEditor.cut')}
          defaultSeconds={defaults.fadeSeconds}
          className="max-w-xs"
        />
      </EditorSection>
    </>
  )

  return (
    <article aria-label={scene.name} className="flex min-w-0 flex-col gap-6">
      <EditorHeader
        scene={scene}
        name={draft.name}
        onName={(name) => set({ name })}
        autoFocus={autoFocusName}
        status={status}
        note={onAir && t('sceneEditor.liveHint')}
        command={
          <Button
            variant="primary"
            disabled={onAir || resting || !parsed.success}
            onClick={() => sendScene({ id: scene.id, name: draft.name })}
          >
            <Radio className="h-4 w-4" aria-hidden="true" />
            {t(
              onAir
                ? 'stage.preview.alreadyOnAir'
                : resting
                  ? 'stage.preview.resting'
                  : 'stage.preview.goLive',
            )}
          </Button>
        }
      >
        <Button className="@4xl:hidden" onClick={() => setPreviewing(true)}>
          <Eye className="h-4 w-4" aria-hidden="true" />
          {t('sceneEditor.preview')}
        </Button>
      </EditorHeader>

      <div className="grid items-start gap-8 @4xl:grid-cols-[minmax(0,1fr)_minmax(20rem,28rem)]">
        <EditorTabs
          label={t('sceneEditor.tabs.label')}
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'picture', label: t('sceneEditor.tabs.picture'), content: picture },
            {
              key: 'effects',
              label: t('sceneEditor.tabs.effects'),
              content: (
                <EffectsPickList effects={draft.effects} onChange={(effects) => set({ effects })} />
              ),
            },
            {
              key: 'heading',
              label: t('sceneEditor.tabs.heading'),
              content: (
                <HeadingSection
                  heading={draft.heading}
                  defaults={defaults.heading}
                  onChange={(heading) => set({ heading })}
                />
              ),
            },
            {
              key: 'texts',
              label: t('sceneEditor.tabs.texts'),
              content: (
                <TextsSection
                  texts={draft.texts}
                  selected={text}
                  onSelect={setTextId}
                  onChange={(texts) => set({ texts })}
                />
              ),
            },
            {
              key: 'audio',
              label: t('sceneEditor.tabs.audio'),
              content: (
                <AudioSection
                  audio={draft.audio}
                  defaultFade={defaults.musicFadeSeconds}
                  onChange={(audio) => set({ audio })}
                />
              ),
            },
          ]}
        />
        <aside className="hidden @4xl:sticky @4xl:top-22 @4xl:block">{stage}</aside>
      </div>

      {previewing && (
        <ScenePreviewDialog onClose={() => setPreviewing(false)}>{stage}</ScenePreviewDialog>
      )}
    </article>
  )
}
