import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'bg-cavity-raised text-zinc-200',
        outline: 'border border-cavity-line bg-transparent text-zinc-300',
        solid: 'bg-frame text-frame-ink',
        dark: 'bg-cavity text-foreground',
        warning: 'border border-amber-500/45 bg-amber-500/15 text-amber-300',
        destructive: 'border border-red-500/45 bg-red-500/15 text-red-300',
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
