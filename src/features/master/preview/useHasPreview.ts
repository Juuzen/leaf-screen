import { useMatch } from 'react-router'

/**
 * Whether the floating preview has a place on this page. The Regia shows the player screen in its
 * own monitor; in the editor of a map it would cover the list of what to paint with.
 */
export function useHasPreview(): boolean {
  const onStage = useMatch('/master/stage') !== null
  const onMap = useMatch('/master/maps/:mapId') !== null
  return !onStage && !onMap
}
