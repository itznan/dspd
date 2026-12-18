import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-white',
        dark: 'bg-cavity text-foreground hover:bg-zinc-800',
        outline:
          'border border-cavity-line bg-transparent text-foreground hover:bg-accent hover:border-zinc-500',
        secondary:
          'bg-cavity-raised text-secondary-foreground hover:bg-zinc-700',
        ghost: 'text-muted-foreground hover:bg-accent hover:text-foreground',
        warning:
          'border border-amber-500/45 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25',
        destructive:
          'border border-red-500/45 bg-red-500/15 text-red-300 hover:bg-red-500/25',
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
