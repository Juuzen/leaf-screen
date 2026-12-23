import { useTranslation } from 'react-i18next'

import { headingAlign, MAX_TEXT_LENGTH, type Heading, type HeadingLook } from '@/domain'
import { TextField } from '@/shared/ui/fields'

import { PICTURE_FADE_CHOICES } from '../secondsChoices'
import { EditorSection } from '../EditorSection'
import { SecondsSelect } from '../SecondsSelect'
import { TextControls } from '../texts/TextControls'

const DELAY_CHOICES = [0, 0.5, 1, 2, 3, 5, 8, 10, 15] as const
const DEFAULT_STYLE = { fontId: null, sizePx: null, color: null, align: null }

type Props = {
  heading: Heading
  defaults: HeadingLook
  onChange: (heading: Heading) => void
}

/** Title and subtitle of the scene: words first; the rest shows once there is something to read. */
export function HeadingSection({ heading, defaults, onChange }: Props) {
  const { t } = useTranslation()
  const set = (changes: Partial<Heading>) => onChange({ ...heading, ...changes })
  const written = heading.title.trim() !== '' || heading.subtitle.trim() !== ''
  const place = heading.place ?? defaults.place
  const { fontId, sizePx, color, align } = heading
  const ownStyle = [fontId, sizePx, color, align].some((part) => part !== null)
  const withScene = heading.stay !== 'manual'

  return (
    <EditorSection title={t('heading.title')} hint={t('heading.hint')}>
      <div className="@container flex flex-col gap-5 rounded-lg bg-slate-900/60 p-4 ring-1 ring-slate-800">
        <div className="grid gap-4 @lg:grid-cols-2">
          <TextField
            label={t('heading.name')}
            placeholder={t('heading.namePlaceholder')}
            maxLength={MAX_TEXT_LENGTH}
            value={heading.title}
            onChange={(e) => set({ title: e.target.value })}
          />
          <TextField
            label={t('heading.subtitle')}
            placeholder={t('heading.subtitlePlaceholder')}
            maxLength={MAX_TEXT_LENGTH}
            value={heading.subtitle}
            onChange={(e) => set({ subtitle: e.target.value })}
          />
        </div>
        {written && (
          <TextControls
            style={{
              value: {
                fontId: fontId ?? defaults.fontId,
                sizePx: sizePx ?? defaults.sizePx,
                color: color ?? defaults.color,
                align: headingAlign({ align, place }),
              },
              // Only what is touched becomes the scene's own.
              onChange: set,
              alignInfo: t('heading.alignInfo'),
              onReset: ownStyle ? () => set(DEFAULT_STYLE) : null,
            }}
            place={{
              value: place,
              onChange: (next) => set({ place: next }),
              onReset: heading.place ? () => set({ place: null }) : null,
            }}
            withScene={withScene}
            onWithScene={(on) => {
              if (on !== withScene) set({ stay: on ? 'timed' : 'manual' })
            }}
            withSceneInfo={t('texts.timing.appearsInfo', { keys: '0' })}
            hideAfter={
              !withScene ? undefined : heading.stay === 'fixed' ? null : heading.staySeconds
            }
            onHideAfter={(seconds) =>
              set(seconds === null ? { stay: 'fixed' } : { stay: 'timed', staySeconds: seconds })
            }
          >
            {withScene && (
              <SecondsSelect
                label={t('heading.delay')}
                info={t('heading.delayInfo')}
                value={heading.delaySeconds}
                choices={DELAY_CHOICES}
                zeroLabel={t('heading.delayNone')}
                onChange={(s) => set({ delaySeconds: s ?? 0 })}
              />
            )}
            <SecondsSelect
              label={t('heading.fade')}
              info={t('heading.fadeInfo')}
              value={heading.fadeSeconds}
              choices={PICTURE_FADE_CHOICES}
              zeroLabel={t('heading.noFade')}
              defaultSeconds={defaults.fadeSeconds}
              onChange={(fadeSeconds) => set({ fadeSeconds })}
            />
          </TextControls>
        )}
      </div>
    </EditorSection>
  )
}
