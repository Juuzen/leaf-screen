import { useId, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'

import type { MapSize, MapText } from '@/domain'

import { useFontFamily } from '../text/useFontFamily'

const LINE_HEIGHT = 1.15
/** From the middle of a line to its baseline, in parts of the size. */
const BASELINE = 0.34
/** How wide a letter is, on average, in parts of the size: a curve needs no more than that. */
const LETTER_WIDTH = 0.62
/** What the GM hides from the players stays readable for the GM. */
const HIDDEN_OPACITY = 0.45

/**
 * The circle a line lies on, its middle at the top (a hill) or at the bottom (a valley). Lines of
 * one text share the centre, so they stay parallel.
 */
function arcPath(radius: number, baseline: number, up: boolean): string {
  const r = Math.max(1, up ? radius - baseline : radius + baseline)
  // Nearly the whole circle: what is too long for it would not be drawn.
  const angle = Math.PI * 0.98
  const x = Math.sin(angle) * r
  const y = up ? radius - Math.cos(angle) * r : Math.cos(angle) * r - radius
  return `M${-x} ${y}A${r} ${r} 0 1 ${up ? 1 : 0} ${x} ${y}`
}

type GrabProps = {
  selectedId: string | null
  onGrab: (text: MapText, e: PointerEvent) => void
  onKeyDown: (text: MapText, e: KeyboardEvent) => void
  /** The thickness of the mark round the selected one, in pixels of the picture. */
  mark: number
}

function Text({ text, grab }: { text: MapText; grab?: GrabProps }) {
  const { t } = useTranslation()
  const id = useId()
  const { family, weight } = useFontFamily(text.fontId)
  const { sizePx, curve } = text
  const spacing = (text.spacing / 100) * sizePx
  const lines = text.text.split('\n')
  const longest = Math.max(...lines.map((line) => line.length), 1)
  const width = longest * (LETTER_WIDTH * sizePx + spacing)
  const radius = curve && width / Math.abs((curve * Math.PI) / 180)
  const style: CSSProperties = {
    fontFamily: family,
    fontWeight: weight,
    fontSize: sizePx,
    letterSpacing: spacing,
    fill: text.color,
    whiteSpace: 'pre',
    ...(text.outline && {
      stroke: text.outlineColor,
      strokeWidth: sizePx * 0.14,
      strokeLinejoin: 'round',
      paintOrder: 'stroke',
    }),
  }
  const selected = grab?.selectedId === text.id
  return (
    <g
      data-testid="map-text"
      transform={`translate(${text.x} ${text.y}) rotate(${text.rotation})`}
      opacity={(text.opacity / 100) * (text.visible ? 1 : HIDDEN_OPACITY)}
      {...(grab && {
        role: 'button',
        tabIndex: 0,
        'aria-pressed': selected,
        'aria-label': t('maps.texts.handle', { text: text.text || t('texts.untitled') }),
        className: 'cursor-move [pointer-events:bounding-box] focus-visible:outline-solid',
        onPointerDown: (e) => grab.onGrab(text, e),
        onKeyDown: (e) => grab.onKeyDown(text, e),
        style: {
          outline: selected ? `${grab.mark}px dashed white` : undefined,
          outlineOffset: grab.mark * 2,
        },
      })}
    >
      <g
        style={{
          filter: text.shadow
            ? `drop-shadow(0 ${sizePx * 0.04}px ${sizePx * 0.06}px rgba(0, 0, 0, 0.85))`
            : undefined,
        }}
      >
        {lines.map((line, i) => {
          const baseline = ((i - (lines.length - 1) / 2) * LINE_HEIGHT + BASELINE) * sizePx
          // Spacing follows every letter, the last one too: half of it brings the line back.
          if (!radius) {
            return (
              <text key={i} x={spacing / 2} y={baseline} textAnchor="middle" style={style}>
                {line}
              </text>
            )
          }
          const path = `${id}-${i}`
          return (
            <g key={i}>
              <defs>
                <path id={path} d={arcPath(radius, baseline, curve > 0)} />
              </defs>
              <text style={style}>
                <textPath href={`#${path}`} startOffset="50%" textAnchor="middle">
                  {line}
                </textPath>
              </text>
            </g>
          )
        })}
      </g>
    </g>
  )
}

/** The names written on a map. With `grab` the GM can take them; the hidden ones are faint. */
export function MapTexts({
  texts,
  picture,
  grab,
}: {
  texts: readonly MapText[]
  picture: MapSize
  grab?: GrabProps
}) {
  if (texts.length === 0) return null
  return (
    <svg
      viewBox={`0 0 ${picture.width} ${picture.height}`}
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      aria-hidden={grab ? undefined : true}
    >
      {texts.map((text) => (
        <Text key={text.id} text={text} grab={grab} />
      ))}
    </svg>
  )
}
