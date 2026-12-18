import * as React from 'react'
import { cn } from '@/lib/utils'

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => (
  <input
    type={type}
    className={cn(
      'flex h-9 w-full rounded-full border border-cavity-border bg-surface-dim px-3.5 py-1 font-mono text-xs text-[#f4f4f5] placeholder:text-[#6b7280] hover:bg-surface-dim-hover focus-visible:outline-none focus-visible:border-accent-live/70 focus-visible:ring-1 focus-visible:ring-accent-live/50 disabled:cursor-not-allowed disabled:opacity-45',
      className,
    )}
    ref={ref}
    {...props}
  />
))
Input.displayName = 'Input'
