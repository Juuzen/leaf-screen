import type { ComponentProps } from 'react'

import { headingAlign, headingPosition, type LiveHeading } from '@/domain'

import { OverlayText } from './OverlayText'

type Props = Omit<
  ComponentProps<typeof OverlayText>,
  'text' | 'textStyle' | 'position' | 'anchor'
> & { heading: LiveHeading }

/** Title and subtitle as one block. */
export function HeadingText({ heading, ...rest }: Props) {
  const { fontId, sizePx, color } = heading
  return (
    <OverlayText
      {...rest}
      text={
        <>
          {heading.title.trim() && <div>{heading.title}</div>}
          {heading.subtitle.trim() && (
            <div style={{ fontSize: '0.45em', marginTop: '0.25em' }}>{heading.subtitle}</div>
          )}
        </>
      }
      textStyle={{
        fontId,
        sizePx,
        color,
        align: headingAlign(heading),
        outline: false,
        shadow: true,
      }}
      position={headingPosition(heading.place)}
      anchor={heading.place.anchor}
    />
  )
}
