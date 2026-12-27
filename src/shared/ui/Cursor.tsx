import { useTheme } from '../theme/themeStore'
import { PixelIcon } from './PixelIcon'

/** Classic JRPG cursor: a white wedge with a dark outline, pointing right at what is active. */
export function Cursor({ className }: { className: string }) {
  const pixel = useTheme((theme) => theme.finish === 'pixel')
  if (pixel) {
    return (
      <PixelIcon
        name="cursor"
        className={`pointer-events-none aspect-[5/7] text-window-frame ${className}`}
      />
    )
  }
  return (
    <svg
      viewBox="0 0 12 14"
      aria-hidden="true"
      className={`pointer-events-none aspect-[6/7] drop-shadow-[0_2px_0_rgba(0,0,0,0.6)] ${className}`}
    >
      <path
        d="M1 1 L11 7 L1 13 Z"
        className="fill-window-frame stroke-window-deep"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}
