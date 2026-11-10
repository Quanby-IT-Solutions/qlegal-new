"use client"

import { createContext, useContext, useEffect, useId, useRef, type ReactNode } from "react"
import { createPortal } from "react-dom"

import { cn } from "../cn.js"

const dialogContext = createContext<{
	open: boolean
	onOpenChange: (open: boolean) => void
	titleId: string
	dismissOnOverlay: boolean
} | null>(null)

function useDialog() {
	const value = useContext(dialogContext)
	if (!value) throw new Error("Dialog controls must render inside a dialog")
	return value
}

const buttonVariant = {
	default: "bg-primary text-primary-foreground",
	outline: "border-border bg-background hover:bg-muted",
	secondary: "bg-secondary text-secondary-foreground",
	ghost: "hover:bg-muted",
	destructive: "bg-destructive/10 text-destructive",
	link: "text-primary underline-offset-4 hover:underline",
} as const

const buttonSize = {
	"default": "h-8 px-3.5",
	"xs": "h-6 px-2.5 text-xs",
	"sm": "h-7 px-3 text-xs",
	"lg": "h-9 px-5",
	"icon": "size-8",
	"icon-xs": "size-6",
	"icon-sm": "size-7",
	"icon-lg": "size-9",
} as const

export function Button({
	variant = "default",
	size = "default",
	className,
	type = "button",
	...props
}: React.ComponentProps<"button"> & {
	variant?: keyof typeof buttonVariant | (string & {})
	size?: keyof typeof buttonSize | (string & {})
}) {
	const variantClass = buttonVariant[variant as keyof typeof buttonVariant] ?? buttonVariant.default
	const sizeClass = buttonSize[size as keyof typeof buttonSize] ?? buttonSize.default
	return (
		<button
			type={type}
			data-variant={variant}
			data-size={size}
			className={cn(
				"inline-flex items-center justify-center rounded-full border border-transparent text-sm font-medium disabled:pointer-events-none disabled:opacity-50",
				variantClass,
				sizeClass,
				className
			)}
			{...props}
		/>
	)
}

export function Label({ className, ...props }: React.ComponentProps<"label">) {
	return <label className={cn("text-sm font-medium", className)} {...props} />
}

export function Input({ className, ...props }: React.ComponentProps<"input">) {
	return (
		<input
			className={cn(
				"border-input bg-background h-8 w-full rounded-xl border px-2.5 text-sm",
				className
			)}
			{...props}
		/>
	)
}

export function Alert({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			role="status"
			className={cn("flex gap-2 rounded-xl border p-3 text-sm", className)}
			{...props}
		/>
	)
}

export function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
	return <div className={className} {...props} />
}

const FOCUSABLE =
	'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function focusableIn(root: HTMLElement): HTMLElement[] {
	return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
		element => !element.hasAttribute("disabled") && element.tabIndex >= 0
	)
}

function useModalShell(open: boolean, onOpenChange: (open: boolean) => void, titleId: string) {
	const panelRef = useRef<HTMLDivElement>(null)
	const onOpenChangeRef = useRef(onOpenChange)
	onOpenChangeRef.current = onOpenChange

	useEffect(() => {
		if (!open) return
		const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
		const panel = panelRef.current
		const inerted: HTMLElement[] = []
		if (panel) {
			for (const child of document.body.children) {
				if (!(child instanceof HTMLElement) || child.contains(panel)) continue
				if (child.hasAttribute("inert")) continue
				child.setAttribute("inert", "")
				inerted.push(child)
			}
		}
		const items = panel ? focusableIn(panel) : []
		;(items[0] ?? panel)?.focus()

		function onKey(event: KeyboardEvent) {
			if (event.key === "Escape") {
				event.preventDefault()
				onOpenChangeRef.current(false)
				return
			}
			if (event.key !== "Tab" || !panel) return
			const focusables = focusableIn(panel)
			if (focusables.length === 0) {
				event.preventDefault()
				panel.focus()
				return
			}
			const index = focusables.indexOf(document.activeElement as HTMLElement)
			const leavingForward = !event.shiftKey && (index === -1 || index === focusables.length - 1)
			const leavingBackward = event.shiftKey && index <= 0
			if (leavingForward || leavingBackward) {
				event.preventDefault()
				focusables[leavingForward ? 0 : focusables.length - 1]?.focus()
			}
		}

		document.addEventListener("keydown", onKey)
		return () => {
			document.removeEventListener("keydown", onKey)
			for (const element of inerted) element.removeAttribute("inert")
			trigger?.focus()
		}
	}, [open])

	return { panelRef, titleId }
}

function DialogRoot({
	open,
	onOpenChange,
	dismissOnOverlay,
	children,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	dismissOnOverlay: boolean
	children: ReactNode
}) {
	const titleId = useId()
	return (
		<dialogContext.Provider value={{ open, onOpenChange, titleId, dismissOnOverlay }}>
			{children}
		</dialogContext.Provider>
	)
}

export function Dialog(props: {
	open: boolean
	onOpenChange: (open: boolean) => void
	children: ReactNode
}) {
	return <DialogRoot dismissOnOverlay {...props} />
}

function ModalSurface({
	role,
	className,
	overlayClassName,
	children,
}: {
	role: "dialog" | "alertdialog"
	className?: string
	overlayClassName?: string
	children: ReactNode
}) {
	const { open, onOpenChange, titleId, dismissOnOverlay } = useDialog()
	const { panelRef } = useModalShell(open, onOpenChange, titleId)
	if (!open || typeof document === "undefined") return null
	return createPortal(
		<>
			<div
				data-testid={role === "dialog" ? "dialog-overlay" : "alertdialog-overlay"}
				className={cn("fixed inset-0 z-50 bg-black/40", overlayClassName)}
				onMouseDown={() => {
					if (dismissOnOverlay) onOpenChange(false)
				}}
			/>
			<div
				ref={panelRef}
				role={role}
				aria-modal="true"
				aria-labelledby={titleId}
				tabIndex={-1}
				className={cn(
					"bg-background fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border p-4 outline-none",
					className
				)}
			>
				{children}
			</div>
		</>,
		document.body
	)
}

export function DialogContent({
	className,
	overlayClassName,
	children,
}: {
	className?: string
	overlayClassName?: string
	children: ReactNode
}) {
	return (
		<ModalSurface role="dialog" className={className} overlayClassName={overlayClassName}>
			{children}
		</ModalSurface>
	)
}

export function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
	return <div className={cn("grid gap-1", className)} {...props} />
}

export function DialogTitle({ className, ...props }: React.ComponentProps<"h2">) {
	const { titleId } = useDialog()
	return <h2 id={titleId} className={cn("text-base font-semibold", className)} {...props} />
}

export function DialogDescription({ className, ...props }: React.ComponentProps<"p">) {
	return <p className={cn("text-muted-foreground text-sm", className)} {...props} />
}

export function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
	return <div className={cn("mt-4 flex justify-end gap-2", className)} {...props} />
}

export function AlertDialog(props: {
	open: boolean
	onOpenChange: (open: boolean) => void
	children: ReactNode
}) {
	return <DialogRoot dismissOnOverlay={false} {...props} />
}

export function AlertDialogContent({
	className,
	overlayClassName,
	children,
}: {
	className?: string
	overlayClassName?: string
	children: ReactNode
}) {
	return (
		<ModalSurface role="alertdialog" className={className} overlayClassName={overlayClassName}>
			{children}
		</ModalSurface>
	)
}

export function AlertDialogHeader(props: React.ComponentProps<"div">) {
	return <div {...props} />
}

export function AlertDialogTitle(props: React.ComponentProps<"h2">) {
	const { titleId } = useDialog()
	return <h2 id={titleId} className="text-base font-semibold" {...props} />
}

export function AlertDialogDescription(props: React.ComponentProps<"p">) {
	return <p className="text-muted-foreground text-sm" {...props} />
}

export function AlertDialogFooter(props: React.ComponentProps<"div">) {
	return <div className="mt-4 flex justify-end gap-2" {...props} />
}

export function AlertDialogCancel({ children, onClick, ...props }: React.ComponentProps<"button">) {
	const { onOpenChange } = useDialog()
	return (
		<Button
			variant="outline"
			{...props}
			onClick={event => {
				onClick?.(event)
				onOpenChange(false)
			}}
		>
			{children}
		</Button>
	)
}

export function AlertDialogAction({ children, ...props }: React.ComponentProps<"button">) {
	return <Button {...props}>{children}</Button>
}
