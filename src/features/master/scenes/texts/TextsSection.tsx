import { Plus } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { createTextOverlay, MAX_SCENE_TEXTS, type TextOverlay } from '@/domain'
import { Button } from '@/shared/ui/Button'
import { panelId, tabId } from '@/shared/ui/tabIds'

import { EditorSection, EmptyNote } from '../EditorSection'
import { TextInspector } from './TextInspector'
import { TextTabs } from './TextTabs'

type Props = {
  texts: readonly TextOverlay[]
  /** The one being edited; undefined when the scene has none. */
  selected: TextOverlay | undefined
  onSelect: (id: string) => void
  onChange: (texts: TextOverlay[]) => void
}

/** The scene's texts, one per tab, and the way to add one. They are placed on the stage beside. */
export function TextsSection({ texts, selected, onSelect, onChange }: Props) {
  const { t } = useTranslation()
  const id = useId()
  const full = texts.length >= MAX_SCENE_TEXTS

  const add = () => {
    const text = createTextOverlay(crypto.randomUUID(), t('texts.editor.newText'))
    onChange([...texts, text])
    onSelect(text.id)
  }
  const remove = (textId: string) => {
    const index = texts.findIndex((x) => x.id === textId)
    const rest = texts.filter((x) => x.id !== textId)
    onChange(rest)
    const next = rest[Math.min(index, rest.length - 1)]
    if (textId === selected?.id && next) onSelect(next.id)
  }

  return (
    <EditorSection
      title={t('texts.editor.title')}
      hint={full ? t('texts.editor.full', { count: MAX_SCENE_TEXTS }) : t('texts.editor.hint')}
      action={
        <Button size="sm" disabled={full} onClick={add}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('texts.editor.add')}
        </Button>
      }
    >
      {selected ? (
        <div className="rounded-lg bg-slate-900/60 ring-1 ring-slate-800">
          <TextTabs
            id={id}
            texts={texts}
            selectedId={selected.id}
            onSelect={onSelect}
            onDelete={remove}
          />
          <div
            role="tabpanel"
            id={panelId(id, selected.id)}
            aria-labelledby={tabId(id, selected.id)}
            className="p-4"
          >
            <TextInspector
              key={selected.id}
              text={selected}
              onChange={(next) => onChange(texts.map((x) => (x.id === next.id ? next : x)))}
            />
          </div>
        </div>
      ) : (
        <EmptyNote>{t('texts.editor.empty')}</EmptyNote>
      )}
    </EditorSection>
  )
}
