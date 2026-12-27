import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Modifier,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  type SortingStrategy,
} from '@dnd-kit/sortable'
import type { ReactNode } from 'react'

import { keepInside } from './regiaModel'

/** Where the items of a scrolling list can be: inside its padding and scrollbars, on screen. */
function contentBox(list: Element) {
  const { left, top } = list.getBoundingClientRect()
  const style = getComputedStyle(list)
  const [pl, pr, pt, pb] = [
    style.paddingLeft,
    style.paddingRight,
    style.paddingTop,
    style.paddingBottom,
  ].map((side) => parseFloat(side) || 0) as [number, number, number, number]
  return {
    left: left + pl,
    top: top + pt,
    width: list.clientWidth - pl - pr,
    height: list.clientHeight - pt - pb,
  }
}

/**
 * The dragged item never leaves the list that scrolls it: past its edge it would make the list
 * longer, which would scroll further, and so on. The padding counts too: the browser adds it
 * after the lowest item.
 */
const insideScroller: Modifier = ({ transform, draggingNodeRect, scrollableAncestors }) => {
  const list = scrollableAncestors[0]
  if (!draggingNodeRect || !list) return transform
  return { ...transform, ...keepInside(transform, draggingNodeRect, contentBox(list)) }
}

const MODIFIERS = [insideScroller]

/** What screen readers hear about a drag stays out of the lists' own landmarks. */
const ACCESSIBILITY = { container: document.body }

type Props = {
  ids: string[]
  strategy: SortingStrategy
  /** The item goes to this position of the list. */
  onMove: (id: string, index: number) => void
  /** The scrolling list; its items call `useSortable`. */
  children: ReactNode
}

/** A list reordered by dragging. Each has its own context: items only meet those of their list. */
export function SortableList({ ids, strategy, onMove, children }: Props) {
  const sensors = useSensors(
    // A few pixels of travel before a drag starts, so a click still selects.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && over.id !== active.id) onMove(String(active.id), ids.indexOf(String(over.id)))
  }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={MODIFIERS}
      accessibility={ACCESSIBILITY}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={ids} strategy={strategy}>
        {children}
      </SortableContext>
    </DndContext>
  )
}
