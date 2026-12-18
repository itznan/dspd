import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-[#f4f4f5] text-[#09090b] hover:bg-white',
        dark: 'border border-cavity-border bg-cavity text-[#f4f4f5] hover:bg-cavity-raised hover:border-cavity-raised-border',
        outline:
          'border border-cavity-border bg-transparent text-[#f4f4f5] hover:bg-cavity-raised hover:border-cavity-raised-border',
        secondary:
          'border border-cavity-raised-border bg-cavity-raised text-[#f4f4f5] hover:bg-[#2c2c35]',
        ghost: 'text-[#9ca3af] hover:bg-cavity-raised hover:text-[#f4f4f5]',
        warning:
          'border border-[#f59e0b]/35 bg-[#f59e0b]/14 text-[#fbbf24] hover:bg-[#f59e0b]/22',
        destructive:
          'border border-[#ef4444]/35 bg-[#ef4444]/14 text-[#f87171] hover:bg-[#ef4444]/22',
      },
      size: {
        default: 'h-9 px-4',
        sm: 'h-7 px-3 text-[11px]',
        lg: 'h-10 px-6 text-sm',
        icon: 'h-8 w-8',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  },
)
Button.displayName = 'Button'
