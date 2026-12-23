import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { headingPosition, MAX_TEXT_LENGTH, type TextOverlay } from '@/domain'

import { TextControls } from './TextControls'

type Props = {
  text: TextOverlay
  onChange: (text: TextOverlay) => void
}

/** Everything about one text: its words, its look, its place, and when it shows and hides. */
export function TextInspector({ text, onChange }: Props) {
  const { t } = useTranslation()
  const wordsId = useId()
  const { anchor, position } = text
  const spot = headingPosition({ anchor, position: null })
  const onSpot = spot.x === position.x && spot.y === position.y

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <label
          htmlFor={wordsId}
          className="text-xs font-medium tracking-wide text-slate-400 uppercase"
        >
          {t('texts.editor.text')}
        </label>
        <textarea
          id={wordsId}
          rows={2}
          maxLength={MAX_TEXT_LENGTH}
          value={text.text}
          placeholder={t('texts.editor.placeholder')}
          onChange={(e) => onChange({ ...text, text: e.target.value })}
          className="w-full resize-y rounded-md border border-slate-600 bg-slate-950 px-3 py-2 text-slate-100 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
        />
      </div>

      <TextControls
        style={{
          value: text.style,
          onChange: (changes) => onChange({ ...text, style: { ...text.style, ...changes } }),
          alignInfo: t('texts.style.alignInfo'),
        }}
        place={{
          value: { anchor, position: onSpot ? null : position },
          onChange: (place) =>
            onChange({ ...text, anchor: place.anchor, position: headingPosition(place) }),
        }}
        withScene={text.autoShow}
        onWithScene={(autoShow) => onChange({ ...text, autoShow })}
        withSceneInfo={t('texts.timing.appearsInfo', { keys: '1–9' })}
        hideAfter={text.autoHideSeconds}
        onHideAfter={(autoHideSeconds) => onChange({ ...text, autoHideSeconds })}
      />
    </div>
  )
}
