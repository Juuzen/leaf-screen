import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isClockComplete, splitPies } from '@/domain'
import type { ClockShape, FINISHES, Style } from '@/shared/theme/theme'
import { useTheme } from '@/shared/theme/themeStore'

import { PieFrame, PieHub } from './PieFrame'
import { SHAPES, slicePath } from './pieShape'
import { BANDS, drawPixelPie, pixelGrid, SMALL_PIE } from './pixelPie'

type Look = { style: Style; finish: (typeof FINISHES)[number]; shape: ClockShape }

type PieProps = {
  look: Look
  slices: number
  /** Filled before the last change, and now: the slices in between move. */
  was: number
  done: number
  size: number
}

const range = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i)

function SmoothPie({ look: { style, shape }, slices, was, done }: PieProps) {
  const paths = useMemo(
    () => range(0, slices).map((i) => slicePath(style, shape, i, slices)),
    [style, shape, slices],
  )
  const draw = (indexes: number[], className: string) =>
    indexes.map((i) => <path key={i} d={paths[i]} className={className} />)
  return (
    <>
      <PieFrame style={style} />
      {draw(range(0, slices), 'clock-empty')}
      <g className="clock-filled">
        {draw(range(0, Math.min(was, done)), 'clock-full')}
        {draw(range(was, done), 'clock-full clock-grow')}
      </g>
      {draw(range(done, was), 'clock-full clock-shrink')}
      <g className="clock-glow">{draw(range(0, slices), '')}</g>
      {style === 'steampunk' && SHAPES[shape].hole === 0 && <PieHub />}
    </>
  )
}

function PixelPie({ look: { style, shape }, slices, was, done, size }: PieProps) {
  const pie = useMemo(() => drawPixelPie(style, shape, slices, size), [style, shape, slices, size])
  /** One ring of squares after the other; then, or before, the whole slice, to hide the seams. */
  const moving = (indexes: number[], className: string) =>
    indexes.flatMap((i) =>
      range(0, BANDS + 1).map((step) => {
        const bands = pie.slices[i]!.bands
        const shown =
          step < BANDS ? [bands[className === 'clock-grow' ? step : BANDS - 1 - step]!] : bands
        const order = className === 'clock-grow' ? step : (step + 1) % (BANDS + 1)
        return (
          <g
            key={`${i}-${step}`}
            className={`clock-squares ${className}`}
            style={{ '--step': order } as object}
          >
            {shown.map((band, k) => (
              <Squares key={k} {...band} />
            ))}
          </g>
        )
      }),
    )
  return (
    <g
      transform={`translate(-60 -60) scale(${120 / pie.cells})`}
      shapeRendering="crispEdges"
      data-outlined={pie.outlined}
    >
      <g className="clock-halo">
        {pie.halo.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
      <path d={pie.deep} className="clock-deep" />
      <path d={pie.core} className="clock-core" />
      <path d={pie.slices.map((s) => s.all).join('')} className="clock-empty" />
      <g className="clock-filled">
        {range(0, Math.min(was, done)).map((i) => (
          <g key={i}>
            {pie.slices[i]!.bands.map((band, k) => (
              <Squares key={k} {...band} />
            ))}
          </g>
        ))}
        {moving(range(was, done), 'clock-grow')}
      </g>
      {moving(range(done, was), 'clock-shrink')}
      <path d={pie.slices.map((s) => s.all).join('')} className="clock-glow" />
      <path d={pie.metal} className="clock-metal" />
    </g>
  )
}

function Squares({ flat, light, shade }: { flat: string; light: string; shade: string }) {
  return (
    <>
      <path d={flat} className="clock-full" />
      <path d={light} className="clock-full clock-light" />
      <path d={shade} className="clock-full clock-shade" />
    </>
  )
}

function Pie(props: PieProps) {
  const { look, done, size } = props
  const side = look.finish === 'pixel' ? pixelGrid(look.style, size).size : size
  const Drawing = look.finish === 'pixel' ? PixelPie : SmoothPie
  const numbered = look.shape === 'ring' && size >= SMALL_PIE
  return (
    <span
      className={`clock-pie ${size < SMALL_PIE ? 'small' : ''}`}
      data-finish-of={look.finish}
      style={{ width: side, height: side }}
    >
      <svg viewBox="-60 -60 120 120" width={side} height={side} aria-hidden="true">
        <Drawing {...props} />
      </svg>
      {numbered && (
        <span className="clock-number" style={{ fontSize: side * 0.22 }}>
          {done}
        </span>
      )}
    </span>
  )
}

type Props = {
  total: number
  done: number
  /** Where the first movement starts from; without it the clock appears as it is. */
  from?: number
  /** Side of each pie, in px. */
  size: number
  /** Seconds before the movement starts. */
  delay?: number
  /** Another look than the one in use, for the samples of the settings. */
  look?: Partial<Look>
}

/**
 * A clock as a row of pies. When its successes change the slices fill up or empty; when it
 * completes they all pulse in white. The movements only change opacity and scale: no colour in
 * between two others.
 */
export function ClockPies({ total, done, from = done, size, delay = 0, look }: Props) {
  const { t } = useTranslation()
  const theme = useTheme()
  const [move, setMove] = useState({ was: from, done, total })
  let shown = move
  if (move.done !== done || move.total !== total) {
    // A clock made longer or shorter is another drawing: nothing to move.
    shown = { was: move.total === total ? move.done : done, done, total }
    setMove(shown)
  }
  const { was } = shown
  const complete = isClockComplete({ total, done }) && was < done
  const full = { style: theme.style, finish: theme.finish, shape: theme.clocks, ...look }

  const pies = splitPies(total).map((slices, i, all) => {
    const first = all.slice(0, i).reduce((sum, n) => sum + n, 0)
    const inPie = (n: number) => Math.min(Math.max(n - first, 0), slices)
    return { slices, was: inPie(was), done: inPie(done), first }
  })
  return (
    <span
      // Again from the start at every change.
      key={`${was}-${done}-${total}`}
      role="img"
      aria-label={t('clocks.progress', { done, total })}
      data-celebrates={complete || undefined}
      className="clock-pies"
      style={{ '--clock-delay': `${delay}s` } as object}
    >
      {pies.map(({ first: key, ...pie }) => (
        <Pie key={key} look={full} size={size} {...pie} />
      ))}
    </span>
  )
}
