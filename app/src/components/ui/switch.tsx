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
        't-toggle peer inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full border border-cavity-raised-border bg-surface-dim px-px focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent-live disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-accent-live data-[state=checked]:bg-accent-live',
        init && 'is-init',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="t-toggle-thumb pointer-events-none block h-3 w-3 rounded-full bg-[#9ca3af] data-[state=checked]:bg-[#09090b]" />
    </SwitchPrimitive.Root>
  )
})
Switch.displayName = 'Switch'
