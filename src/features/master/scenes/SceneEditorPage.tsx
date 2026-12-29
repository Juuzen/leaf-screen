import { useTranslation } from 'react-i18next'
import { useParams, useSearchParams } from 'react-router'

import { library } from '@/app/library/library'
import { useLiveQuery } from '@/app/library/liveQuery'

import { EditorTopBar } from './EditorHeader'
import { NarrativeSceneEditor } from './NarrativeSceneEditor'
import { EncounterEditor } from './EncounterEditor'

/**
 * One scene of the Regia, on its own page: the narrative editor (picture, transition) or the
 * encounter editor (party, enemies, ambience, layout).
 */
export function SceneEditorPage() {
  const { t } = useTranslation()
  const { sceneId = '' } = useParams()
  const [params] = useSearchParams()
  // undefined while loading, null when there is no such scene (deleted, old link).
  const scene = useLiveQuery(
    async () => (await library.getScene(sceneId)) ?? null,
    `scene:${sceneId}`,
  )
  const isNew = params.get('new') === '1'

  if (scene === undefined) return null

  return (
    <section aria-labelledby="scene-editor-title" className="flex flex-col gap-6">
      {scene === null ? (
        <>
          <EditorTopBar scene={null} />
          <p className="text-sm text-muted">{t('sceneEditor.missing')}</p>
        </>
      ) : scene.kind === 'narrative' ? (
        <NarrativeSceneEditor key={scene.id} scene={scene} autoFocusName={isNew} />
      ) : (
        <EncounterEditor key={scene.id} scene={scene} autoFocusName={isNew} />
      )}
    </section>
  )
}
