import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'border border-cavity-raised-border bg-cavity-raised text-[#f4f4f5]',
        outline: 'border border-cavity-border bg-transparent text-[#9ca3af]',
        solid: 'bg-[#f4f4f5] text-[#09090b]',
        nominal:
          'border border-[#34d399]/30 bg-[#34d399]/12 text-[#34d399]',
        warning:
          'border border-[#f59e0b]/35 bg-[#f59e0b]/14 text-[#fbbf24]',
        destructive:
          'border border-[#ef4444]/35 bg-[#ef4444]/14 text-[#f87171]',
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
