import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'border-border bg-secondary text-zinc-200',
        outline: 'border-border bg-transparent text-muted-foreground',
        solid: 'border-zinc-200 bg-zinc-200 text-zinc-950',
        warning: 'border-amber-500/40 bg-amber-500/10 text-amber-400',
        destructive: 'border-red-500/40 bg-red-500/10 text-red-400',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
