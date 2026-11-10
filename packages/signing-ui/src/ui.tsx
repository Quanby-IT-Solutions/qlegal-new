import { createContext, useContext, type ReactNode } from "react"

import { cn } from "./cn.js"

const buttonClass = {
	default: "bg-primary text-primary-foreground",
	outline: "border-border bg-background hover:bg-muted",
	ghost: "hover:bg-muted",
} as const

const buttonSize = {
	default: "h-8 px-3.5",
	sm: "h-7 px-3 text-xs",
	icon: "size-8",
} as const

export function Button({
	variant = "default",
	size = "default",
	className,
	type = "button",
	...props
}: React.ComponentProps<"button"> & {
	variant?: keyof typeof buttonClass
	size?: keyof typeof buttonSize
}) {
	return (
		<button
			type={type}
			className={cn(
				"inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-transparent text-sm font-medium outline-none transition-all disabled:pointer-events-none disabled:opacity-50",
				buttonClass[variant],
				buttonSize[size],
				className
			)}
			{...props}
		/>
	)
}

export function Card({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			className={cn(
				"border-border bg-card text-card-foreground flex flex-col gap-4 overflow-hidden rounded-2xl border py-4 text-sm shadow-sm",
				className
			)}
			{...props}
		/>
	)
}

export function CardContent({ className, ...props }: React.ComponentProps<"div">) {
	return <div className={cn("px-4", className)} {...props} />
}

export function Label({ className, ...props }: React.ComponentProps<"label">) {
	return <label className={cn("text-sm font-medium", className)} {...props} />
}

export function Input({ className, ...props }: React.ComponentProps<"input">) {
	return (
		<input
			className={cn(
				"border-input bg-background h-8 w-full rounded-xl border px-2.5 text-sm outline-none",
				className
			)}
			{...props}
		/>
	)
}

export function Tabs({
	value,
	onValueChange,
	className,
	children,
}: {
	value: string
	onValueChange: (value: string) => void
	className?: string
	children: ReactNode
}) {
	return (
		<div className={cn("flex flex-col gap-2", className)} data-value={value}>
			<TabsContext value={value} onValueChange={onValueChange}>
				{children}
			</TabsContext>
		</div>
	)
}

const TabState = createContext<{ value: string; onValueChange: (value: string) => void } | null>(
	null
)

function TabsContext({
	value,
	onValueChange,
	children,
}: {
	value: string
	onValueChange: (value: string) => void
	children: ReactNode
}) {
	return <TabState.Provider value={{ value, onValueChange }}>{children}</TabState.Provider>
}

export function TabsList({
	className,
	children,
	variant: _variant,
}: {
	className?: string
	children: ReactNode
	variant?: string
}) {
	return (
		<div
			role="tablist"
			className={cn("bg-muted inline-flex w-full gap-1 rounded-lg p-1", className)}
		>
			{children}
		</div>
	)
}

export function TabsTrigger({
	value,
	className,
	children,
}: {
	value: string
	className?: string
	children: ReactNode
}) {
	const state = useContext(TabState)
	const selected = state?.value === value
	return (
		<button
			type="button"
			role="tab"
			aria-selected={selected}
			className={cn(
				"flex-1 rounded-md px-2 py-1 text-sm",
				selected && "bg-background shadow-sm",
				className
			)}
			onClick={() => state?.onValueChange(value)}
		>
			{children}
		</button>
	)
}

export function TabsContent({
	value,
	className,
	children,
}: {
	value: string
	className?: string
	children: ReactNode
}) {
	const state = useContext(TabState)
	if (state && state.value !== value) return null
	return (
		<div role="tabpanel" className={className}>
			{children}
		</div>
	)
}
