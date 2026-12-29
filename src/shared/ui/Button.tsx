import type { ButtonHTMLAttributes, Ref } from 'react'

export type ButtonVariant =
  'primary' | 'secondary' | 'danger' | 'danger-outline' | 'success' | 'ghost'
type Size = 'sm' | 'md'

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'relief bg-command text-on-command hover:bg-command-hover focus-visible:outline-focus',
  secondary:
    'relief bg-raised text-ink ring-1 ring-stroke hover:bg-hover focus-visible:outline-muted',
  danger:
    'relief bg-danger text-on-signal hover:bg-danger-hover focus-visible:outline-danger-focus',
  // Deletes, after asking: the filled one is in the dialog.
  'danger-outline':
    'text-danger-ink ring-1 ring-danger-hover/80 hover:bg-danger-soft hover:text-danger-text focus-visible:outline-danger-focus',
  success:
    'relief bg-success text-on-signal hover:bg-success-hover focus-visible:outline-success-focus',
  ghost: 'text-soft hover:bg-raised hover:text-ink-strong focus-visible:outline-muted',
}

const SIZES: Record<Size, string> = {
  sm: 'h-8 px-2.5 text-sm',
  md: 'h-10 px-4 text-sm',
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: Size
  ref?: Ref<HTMLButtonElement>
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={`control inline-flex shrink-0 items-center justify-center gap-1.5 font-medium disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    />
  )
}
