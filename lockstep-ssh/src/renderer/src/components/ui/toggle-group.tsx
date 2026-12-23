import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui'

export function ToggleGroup(
  props: React.ComponentProps<typeof ToggleGroupPrimitive.Root>
): React.JSX.Element {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      className="flex rounded-control bg-secondary p-[3px]"
      {...props}
    />
  )
}

export function ToggleGroupItem(
  props: React.ComponentProps<typeof ToggleGroupPrimitive.Item>
): React.JSX.Element {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className="h-7 rounded-[6px] px-3.5 font-bold transition-colors duration-200 hover:bg-accent disabled:opacity-50 data-[state=on]:bg-[rgb(247_247_247/18%)]"
      {...props}
    />
  )
}
