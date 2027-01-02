import { Eye, EyeOff, Plus, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  createMapText,
  HALF_TURN,
  MAX_LETTER_SPACING,
  MAX_MAP_TEXT_SIZE,
  MAX_MAP_TEXTS,
  MAX_TEXT_LENGTH,
  MIN_LETTER_SPACING,
  MIN_MAP_TEXT_OPACITY,
  MIN_MAP_TEXT_SIZE,
  type MapSize,
  type MapText,
  type MapView,
} from '@/domain'
import { Button } from '@/shared/ui/Button'
import { Slider, TextAreaField } from '@/shared/ui/fields'

import { FontSelect } from '../fonts/FontSelect'
import { ColorField } from './ColorField'
import { Exact } from './Exact'
import { CHOICE, CHOICE_OFF, CHOICE_ON } from './styles'

/** A first text, and the largest: parts of the picture's width. */
const FIRST_SIZE = 1 / 46
const LARGEST_SIZE = 1 / 5

function TextLook({
  text,
  picture,
  onChange,
}: {
  text: MapText
  picture: MapSize
  onChange: (changes: Partial<MapText>) => void
}) {
  const { t } = useTranslation()
  const largest = Math.round(picture.width * LARGEST_SIZE)
  return (
    <section className="flex flex-col gap-4 border-t border-line pt-4">
      <TextAreaField
        label={t('texts.editor.text')}
        rows={2}
        maxLength={MAX_TEXT_LENGTH}
        value={text.text}
        onValueChange={(words) => onChange({ text: words })}
      />
      <div className="flex items-end gap-3">
        <FontSelect
          label={t('texts.style.font')}
          className="min-w-0 flex-1"
          value={text.fontId}
          onChange={(fontId) => onChange({ fontId })}
        />
        <ColorField
          label={t('texts.style.color')}
          value={text.color}
          onChange={(color) => onChange({ color })}
        />
      </div>
      <Exact
        label={t('maps.texts.size')}
        unit="px"
        value={text.sizePx}
        min={MIN_MAP_TEXT_SIZE}
        max={Math.min(Math.max(largest, text.sizePx, 100), MAX_MAP_TEXT_SIZE)}
        onChange={(sizePx) => onChange({ sizePx })}
      />
      <Slider
        label={t('maps.texts.opacity')}
        min={MIN_MAP_TEXT_OPACITY}
        max={100}
        step={5}
        value={text.opacity}
        format={(v) => `${v}%`}
        onChange={(opacity) => onChange({ opacity })}
      />
      <div className="flex items-end gap-2">
        {(['outline', 'shadow'] as const).map((part) => (
          <button
            key={part}
            type="button"
            aria-pressed={text[part]}
            onClick={() => onChange({ [part]: !text[part] })}
            className={`${CHOICE} h-10 px-3 text-sm ${text[part] ? CHOICE_ON : CHOICE_OFF}`}
          >
            {t(`texts.style.${part}`)}
          </button>
        ))}
        {text.outline && (
          <ColorField
            label={t('maps.texts.outlineColor')}
            value={text.outlineColor}
            onChange={(outlineColor) => onChange({ outlineColor })}
          />
        )}
      </div>
      <Exact
        label={t('maps.texts.spacing')}
        unit="%"
        value={text.spacing}
        min={MIN_LETTER_SPACING}
        max={MAX_LETTER_SPACING}
        onChange={(spacing) => onChange({ spacing: Math.round(spacing) })}
      />
      {(['rotation', 'curve'] as const).map((turn) => (
        <Exact
          key={turn}
          label={t(`maps.texts.${turn}`)}
          unit="°"
          value={text[turn]}
          min={-HALF_TURN}
          max={HALF_TURN}
          onChange={(degrees) => onChange({ [turn]: Math.round(degrees) })}
        />
      ))}
    </section>
  )
}

type Props = {
  texts: readonly MapText[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  onChange: (id: string, changes: Partial<MapText>) => void
  /** Another list: a text was added, or deleted. */
  onTexts: (texts: MapText[]) => void
  picture: MapSize
  /** A new text goes in the middle of what the GM is looking at. */
  view: MapView
}

/** Every text of the map in one place, and the look of the chosen one. */
export function TextsTab({ texts, selectedId, onSelect, onChange, onTexts, picture, view }: Props) {
  const { t } = useTranslation()
  const selected = texts.find((text) => text.id === selectedId)
  const full = texts.length >= MAX_MAP_TEXTS

  const add = () => {
    const at = {
      x: view.x * picture.width,
      y: view.y * picture.height,
      sizePx: Math.max(MIN_MAP_TEXT_SIZE, Math.round(picture.width * FIRST_SIZE)),
    }
    const text = createMapText(crypto.randomUUID(), t('maps.texts.new'), at, selected)
    onTexts([...texts, text])
    onSelect(text.id)
  }
  const remove = (id: string) => {
    const index = texts.findIndex((text) => text.id === id)
    const rest = texts.filter((text) => text.id !== id)
    onTexts(rest)
    if (id === selectedId) onSelect((rest[index] ?? rest[index - 1])?.id ?? null)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-soft">
          {full ? t('maps.texts.full', { count: MAX_MAP_TEXTS }) : t('maps.texts.intro')}
        </p>
        <Button size="sm" disabled={full} onClick={add}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('texts.editor.add')}
        </Button>
      </div>
      {texts.length === 0 ? (
        <p className="rounded-lg border border-dashed border-edge px-4 py-6 text-sm text-muted">
          {t('maps.texts.empty')}
        </p>
      ) : (
        <ul
          aria-label={t('maps.texts.list')}
          className="-mx-1 flex max-h-56 flex-col gap-1 overflow-y-auto p-1"
        >
          {texts.map((text) => {
            const on = text.id === selectedId
            const words = text.text.replace(/\s+/g, ' ').trim() || t('texts.untitled')
            const Icon = text.visible ? Eye : EyeOff
            return (
              <li
                key={text.id}
                className={`flex shrink-0 items-center gap-1 rounded-md ring-1 ring-inset ${
                  on
                    ? 'bg-accent/20 text-ink-strong ring-focus'
                    : 'text-soft ring-line hover:bg-raised'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={text.visible}
                  aria-label={t('maps.texts.visible', { text: words })}
                  title={t(text.visible ? 'maps.texts.seen' : 'maps.texts.hidden')}
                  onClick={() => onChange(text.id, { visible: !text.visible })}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded text-muted hover:text-ink-strong focus-visible:outline-2 focus-visible:outline-focus"
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-current={on || undefined}
                  onClick={() => onSelect(text.id)}
                  className={`h-9 min-w-0 flex-1 truncate rounded text-left text-sm focus-visible:outline-2 focus-visible:outline-focus ${
                    text.visible ? '' : 'text-muted'
                  }`}
                >
                  {words}
                </button>
                <button
                  type="button"
                  aria-label={t('maps.texts.delete', { text: words })}
                  title={t('maps.delete')}
                  onClick={() => remove(text.id)}
                  className="mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted hover:bg-hover hover:text-danger-ink focus-visible:outline-2 focus-visible:outline-focus"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {selected && (
        <TextLook
          key={selected.id}
          text={selected}
          picture={picture}
          onChange={(changes) => onChange(selected.id, changes)}
        />
      )}
    </div>
  )
}
