import type { ButtonHTMLAttributes } from 'react'

/** The package's own controls, styled with the app's design tokens (`accent`, `line-strong`, `surface`, `ink`). */

const VARIANTS = {
  primary: 'bg-accent text-white hover:bg-accent-hover',
  secondary: 'bg-surface text-ink border border-line-strong hover:bg-surface-2',
}

export function Button({
  variant = 'secondary',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-[10px] px-3.5 text-sm font-semibold transition-colors ${VARIANTS[variant]} ${className}`}
    />
  )
}

/** Text inputs and selects. `max-w-full`: a select is as wide as its longest option, which must not widen the page. */
export const inputCls =
  'h-11 min-w-0 max-w-full rounded-[10px] border border-line-strong bg-surface px-3 text-ink'
