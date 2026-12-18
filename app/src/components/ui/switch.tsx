import * as React from 'react'
import * as SwitchPrimitive from '@radix-ui/react-switch'
import { cn } from '@/lib/utils'

export const Switch = React.forwardRef<
  React.ComponentRef<typeof SwitchPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>
>(({ className, onCheckedChange, checked, ...props }, ref) => {
  const [init, setInit] = React.useState(false)
  return (
    <SwitchPrimitive.Root
      ref={ref}
      checked={checked}
      data-on={checked ? 'true' : 'false'}
      onCheckedChange={(val) => {
        if (!init) setInit(true)
        onCheckedChange?.(val)
      }}
      className={cn(
        't-toggle peer inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full border border-zinc-700 bg-zinc-900 px-px focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-zinc-200 data-[state=checked]:bg-zinc-200',
        init && 'is-init',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="t-toggle-thumb pointer-events-none block h-3 w-3 rounded-full bg-zinc-400 data-[state=checked]:bg-zinc-950" />
    </SwitchPrimitive.Root>
  )
})
Switch.displayName = 'Switch'
