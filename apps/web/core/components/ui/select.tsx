"use client"

import * as React from "react"
import { Select as SelectPrimitive } from "@base-ui/react/select"
import {
	ArrowDown01Icon,
	ArrowUp01Icon,
	Tick02Icon,
	UnfoldMoreIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/core/components/ui/command"
import {
	MobilePickerSheet,
	MobilePickerSheetContext,
	useMobilePickerSheet,
} from "@/core/components/ui/mobile-picker-sheet"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { cn } from "@/core/lib/utils"

export const SelectAppearanceContext = React.createContext(false)

export function SearchableSelectScope({
	children,
	mobileSheet = false,
}: {
	children: React.ReactNode
	/** Below `md`, open searchable dropdowns as a bottom-sheet picker instead of a popover. */
	mobileSheet?: boolean
}) {
	const content = (
		<SelectAppearanceContext.Provider value={true}>{children}</SelectAppearanceContext.Provider>
	)
	return mobileSheet ? (
		<MobilePickerSheetContext.Provider value={true}>{content}</MobilePickerSheetContext.Provider>
	) : (
		content
	)
}

const Select: typeof SelectPrimitive.Root = function Select(
	props: React.ComponentProps<typeof SelectPrimitive.Root>
) {
	const searchable = React.useContext(SelectAppearanceContext)
	return searchable && !props.multiple ? (
		<SearchableSelectRoot {...props} />
	) : (
		<SelectPrimitive.Root {...props} />
	)
} as typeof SelectPrimitive.Root

function optionText(node: React.ReactNode): string {
	if (typeof node === "string" || typeof node === "number") return String(node)
	if (Array.isArray(node)) return node.map(optionText).join(" ")
	if (React.isValidElement<{ children?: React.ReactNode }>(node))
		return optionText(node.props.children)
	return ""
}
function SearchableSelectRoot(props: React.ComponentProps<typeof SelectPrimitive.Root>) {
	const [open, setOpen] = React.useState(false)
	const [localValue, setLocalValue] = React.useState(props.defaultValue)
	const value = props.value !== undefined ? props.value : localValue
	let trigger: React.ComponentProps<typeof SelectTrigger> = {}
	let placeholder = "Select an option"
	const options: Array<{ value: unknown; label: React.ReactNode; disabled?: boolean }> = []
	function collect(nodes: React.ReactNode) {
		React.Children.forEach(nodes, node => {
			if (
				!React.isValidElement<{
					children?: React.ReactNode
					value?: unknown
					disabled?: boolean
					placeholder?: string
				}>(node)
			)
				return
			if (node.type === SelectTrigger)
				trigger = node.props as React.ComponentProps<typeof SelectTrigger>
			if (node.type === SelectValue && node.props.placeholder) placeholder = node.props.placeholder
			if (node.type === SelectItem)
				options.push({
					value: node.props.value,
					label: node.props.children,
					disabled: node.props.disabled,
				})
			else collect(node.props.children)
		})
	}
	collect(props.children)
	const selected = options.find(option => option.value === value)
	const listId = React.useId()
	const mobileSheet = useMobilePickerSheet()
	const chooseOption = (option: (typeof options)[number]) => {
		setLocalValue(option.value)
		;(props.onValueChange as ((value: unknown) => void) | undefined)?.(option.value)
		setOpen(false)
	}
	const triggerProps = {
		"id": trigger.id,
		"disabled": props.disabled || trigger.disabled,
		"role": "combobox",
		"aria-expanded": open,
		"aria-controls": listId,
		"aria-label": trigger["aria-label"],
		"aria-invalid": trigger["aria-invalid"],
		"aria-describedby": trigger["aria-describedby"],
		"className": cn(
			"border-input focus-visible:ring-ring/50 flex min-h-9 w-full items-center justify-between gap-2 rounded-lg border bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:ring-3 disabled:opacity-50",
			trigger.className
		),
	} as const
	const triggerContent = (
		<>
			<span
				className={cn(
					"min-w-0 flex-1 text-left leading-snug",
					!selected && "text-muted-foreground"
				)}
			>
				{selected?.label ?? placeholder}
			</span>
			<HugeiconsIcon icon={UnfoldMoreIcon} className="size-4 shrink-0" />
		</>
	)
	if (mobileSheet) {
		return (
			<>
				<button
					type="button"
					{...triggerProps}
					aria-haspopup="dialog"
					onClick={() => setOpen(true)}
				>
					{triggerContent}
				</button>
				<MobilePickerSheet
					open={open}
					onOpenChange={setOpen}
					title={trigger["aria-label"] ?? placeholder}
					searchPlaceholder="Search options…"
					emptyText="No options found."
					listId={listId}
					options={options.map((option, index) => ({
						key: String(index),
						label: option.label,
						text: optionText(option.label),
						selected: option.value === value,
						disabled: option.disabled,
					}))}
					onSelect={key => {
						const option = options[Number(key)]
						if (option) chooseOption(option)
					}}
				/>
			</>
		)
	}
	return (
		<Popover open={open} onOpenChange={setOpen} modal={false}>
			<PopoverTrigger {...triggerProps}>{triggerContent}</PopoverTrigger>
			<PopoverContent
				align="start"
				side="bottom"
				sideOffset={4}
				className="w-(--anchor-width) gap-0 overflow-hidden p-0 shadow-lg"
			>
				<Command>
					<CommandInput placeholder="Search options…" />
					<CommandList
						id={listId}
						className="max-h-[min(16rem,calc(var(--available-height)-4rem))]"
					>
						<CommandEmpty>No options found.</CommandEmpty>
						<CommandGroup>
							{options.map((option, index) => (
								<CommandItem
									key={String(option.value)}
									value={String(index)}
									keywords={[optionText(option.label)]}
									disabled={option.disabled}
									data-checked={option.value === value || undefined}
									className="items-start py-2.5 whitespace-normal"
									onSelect={() => chooseOption(option)}
								>
									{option.label}
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	)
}

function SelectGroup({ className, ...props }: SelectPrimitive.Group.Props) {
	return (
		<SelectPrimitive.Group
			data-slot="select-group"
			className={cn("scroll-my-1 p-1", className)}
			{...props}
		/>
	)
}

function SelectValue({ className, ...props }: SelectPrimitive.Value.Props) {
	return (
		<SelectPrimitive.Value
			data-slot="select-value"
			className={cn("flex flex-1 text-left", className)}
			{...props}
		/>
	)
}

function SelectTrigger({
	className,
	size = "default",
	children,
	...props
}: SelectPrimitive.Trigger.Props & {
	size?: "sm" | "default"
}) {
	const documentStyle = React.useContext(SelectAppearanceContext)
	return (
		<SelectPrimitive.Trigger
			data-slot="select-trigger"
			data-size={size}
			className={cn(
				"border-input focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 flex w-fit items-center justify-between gap-1.5 rounded-lg border bg-transparent py-2 pr-2 pl-2.5 text-sm whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-3 data-[size=default]:h-8 data-[size=sm]:h-7 data-[size=sm]:rounded-[min(var(--radius-md),10px)] *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-1.5 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
				documentStyle &&
					"h-auto min-h-9 w-full gap-2 px-2.5 py-2 whitespace-normal data-[size=default]:h-auto",
				className
			)}
			{...props}
		>
			{children}
			<SelectPrimitive.Icon
				render={
					<HugeiconsIcon
						icon={UnfoldMoreIcon}
						strokeWidth={2}
						className="text-muted-foreground pointer-events-none size-4"
					/>
				}
			/>
		</SelectPrimitive.Trigger>
	)
}

function SelectContent({
	className,
	children,
	side = "bottom",
	sideOffset = 4,
	align = "center",
	alignOffset = 0,
	alignItemWithTrigger = false,
	...props
}: SelectPrimitive.Popup.Props &
	Pick<
		SelectPrimitive.Positioner.Props,
		"align" | "alignOffset" | "side" | "sideOffset" | "alignItemWithTrigger"
	>) {
	const documentStyle = React.useContext(SelectAppearanceContext)

	return (
		<SelectPrimitive.Portal>
			<SelectPrimitive.Positioner
				side={side}
				sideOffset={sideOffset}
				align={align}
				alignOffset={alignOffset}
				alignItemWithTrigger={documentStyle ? false : alignItemWithTrigger}
				className={documentStyle ? "isolate z-[100]" : "isolate z-50"}
			>
				<SelectPrimitive.Popup
					data-slot="select-content"
					data-align-trigger={alignItemWithTrigger}
					className={cn(
						"text-popover-foreground ring-foreground/10 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 bg-popover **:data-[slot$=-separator]:bg-foreground/5 **:data-[variant=destructive]:focus:bg-foreground/10! **:data-[variant=destructive]:text-accent-foreground! **:data-[variant=destructive]:**:text-accent-foreground! relative isolate z-50 max-h-(--available-height) w-(--anchor-width) min-w-36 origin-(--transform-origin) animate-none! overflow-x-hidden overflow-y-auto rounded-lg shadow-md ring-1 duration-100 data-[align-trigger=true]:animate-none",
						documentStyle && "max-h-64 rounded-xl border p-1 shadow-lg",
						className
					)}
					{...props}
				>
					<SelectScrollUpButton />
					<SelectPrimitive.List>{children}</SelectPrimitive.List>
					<SelectScrollDownButton />
				</SelectPrimitive.Popup>
			</SelectPrimitive.Positioner>
		</SelectPrimitive.Portal>
	)
}

function SelectLabel({ className, ...props }: SelectPrimitive.GroupLabel.Props) {
	return (
		<SelectPrimitive.GroupLabel
			data-slot="select-label"
			className={cn("text-muted-foreground px-1.5 py-1 text-xs", className)}
			{...props}
		/>
	)
}

function SelectItem({ className, children, ...props }: SelectPrimitive.Item.Props) {
	const documentStyle = React.useContext(SelectAppearanceContext)
	return (
		<SelectPrimitive.Item
			data-slot="select-item"
			className={cn(
				"hover:!bg-primary hover:!text-primary-foreground hover:**:!text-primary-foreground data-highlighted:!bg-primary data-highlighted:!text-primary-foreground data-highlighted:**:!text-primary-foreground relative flex w-full cursor-default items-center gap-1.5 rounded-md py-1 pr-8 pl-1.5 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2",
				documentStyle &&
					"hover:!bg-primary hover:!text-primary-foreground items-start px-3 py-2.5 whitespace-normal",
				className
			)}
			{...props}
		>
			<SelectPrimitive.ItemText
				className={cn(
					"flex flex-1 shrink-0 gap-2",
					documentStyle ? "leading-snug whitespace-normal" : "whitespace-nowrap"
				)}
			>
				{children}
			</SelectPrimitive.ItemText>
			<SelectPrimitive.ItemIndicator
				render={
					<span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center" />
				}
			>
				<HugeiconsIcon icon={Tick02Icon} strokeWidth={2} className="pointer-events-none" />
			</SelectPrimitive.ItemIndicator>
		</SelectPrimitive.Item>
	)
}

function SelectSeparator({ className, ...props }: SelectPrimitive.Separator.Props) {
	return (
		<SelectPrimitive.Separator
			data-slot="select-separator"
			className={cn("bg-border pointer-events-none -mx-1 my-1 h-px", className)}
			{...props}
		/>
	)
}

function SelectScrollUpButton({
	className,
	...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpArrow>) {
	return (
		<SelectPrimitive.ScrollUpArrow
			data-slot="select-scroll-up-button"
			className={cn(
				"bg-popover top-0 z-10 flex w-full cursor-default items-center justify-center py-1 [&_svg:not([class*='size-'])]:size-4",
				className
			)}
			{...props}
		>
			<HugeiconsIcon icon={ArrowUp01Icon} strokeWidth={2} />
		</SelectPrimitive.ScrollUpArrow>
	)
}

function SelectScrollDownButton({
	className,
	...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownArrow>) {
	return (
		<SelectPrimitive.ScrollDownArrow
			data-slot="select-scroll-down-button"
			className={cn(
				"bg-popover bottom-0 z-10 flex w-full cursor-default items-center justify-center py-1 [&_svg:not([class*='size-'])]:size-4",
				className
			)}
			{...props}
		>
			<HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} />
		</SelectPrimitive.ScrollDownArrow>
	)
}

export {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectLabel,
	SelectScrollDownButton,
	SelectScrollUpButton,
	SelectSeparator,
	SelectTrigger,
	SelectValue,
}
