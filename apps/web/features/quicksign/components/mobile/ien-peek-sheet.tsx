"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	ArrowUp01Icon,
	File01Icon,
	FileValidationIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

/** Vertical travel on the handle or header that counts as a swipe rather than a tap. */
const SWIPE_PX = 24

/** h-12 / rounded-xl / text-base: the sheet and page action buttons in the IEN mobile designs. */
export const IEN_SHEET_BUTTON = "h-12 w-full rounded-xl text-base font-semibold"

/**
 * Room at the end of the page for a docked peek sheet so nothing hides behind it: the
 * header (4rem plus the handle) and, when present, one row of footer buttons.
 */
export function ienPeekSheetSpacerClass(hasFooter: boolean): string {
	return hasFooter
		? "h-[calc(10.5rem+max(1.5rem,env(safe-area-inset-bottom)))]"
		: "h-[calc(6rem+max(1rem,env(safe-area-inset-bottom)))]"
}

/**
 * Mobile peeking sheet (IEN session redesign): collapsed it shows one header row (tile,
 * title, meta, chevron) docked to the bottom with an optional sticky footer; tapping or
 * swiping up opens the body over a scrim, and the footer stays put. `inline` renders the
 * same header and body inside the page (several documents on one page).
 */
export function IenPeekSheet({
	title,
	meta,
	tone = "document",
	"expanded": expandedProp,
	onExpandedChange,
	children,
	footer,
	floatingAction,
	placement = "fixed",
	label,
	className,
	"data-testid": testId,
}: {
	"title": string
	"meta"?: React.ReactNode
	/** `notarized` paints the tile green with a checked file. */
	"tone"?: "document" | "notarized"
	/** Controlled open state; omit to let the sheet manage it. */
	"expanded"?: boolean
	"onExpandedChange"?: (expanded: boolean) => void
	/** Body shown while open. */
	"children"?: React.ReactNode
	/** Sticky actions under the header and body, shown open or closed. */
	"footer"?: React.ReactNode
	/** Round button that rides on the sheet's top edge while it peeks (e.g. QChat). */
	"floatingAction"?: React.ReactNode
	"placement"?: "fixed" | "inline"
	/** Accessible name of the sheet region. */
	"label"?: string
	"className"?: string
	"data-testid"?: string
}) {
	const [expandedState, setExpandedState] = React.useState(false)
	const expanded = expandedProp ?? expandedState
	const setExpanded = React.useCallback(
		(value: boolean) => {
			if (expandedProp === undefined) setExpandedState(value)
			onExpandedChange?.(value)
		},
		[expandedProp, onExpandedChange]
	)
	const bodyId = React.useId()
	const swipe = React.useRef<{ pointerId: number; startY: number } | null>(null)
	const suppressClick = React.useRef(false)
	const fixed = placement === "fixed"

	React.useEffect(() => {
		if (!fixed || !expanded) return
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") setExpanded(false)
		}
		window.addEventListener("keydown", onKeyDown)
		return () => window.removeEventListener("keydown", onKeyDown)
	}, [expanded, fixed, setExpanded])

	const gestureHandlers = {
		onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
			if (event.button !== 0) return
			swipe.current = { pointerId: event.pointerId, startY: event.clientY }
		},
		onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
			const start = swipe.current
			swipe.current = null
			if (!start || start.pointerId !== event.pointerId) return
			const travel = event.clientY - start.startY
			if (Math.abs(travel) < SWIPE_PX) return
			suppressClick.current = true
			setExpanded(travel < 0)
		},
		onPointerCancel: () => {
			swipe.current = null
		},
		onClick: () => {
			if (suppressClick.current) {
				suppressClick.current = false
				return
			}
			setExpanded(!expanded)
		},
	}

	return (
		<>
			{fixed && expanded ? (
				<button
					type="button"
					aria-label="Close sheet"
					tabIndex={-1}
					data-testid="ien-peek-sheet-scrim"
					className="fixed inset-0 z-40 bg-black/40"
					onClick={() => setExpanded(false)}
				/>
			) : null}
			<section
				aria-label={label ?? title}
				data-testid={testId}
				data-state={expanded ? "expanded" : "collapsed"}
				data-placement={placement}
				className={cn(
					"bg-card text-card-foreground flex flex-col",
					fixed
						? "fixed inset-x-0 bottom-0 z-40 max-h-[min(85lvh,calc(100lvh-4rem))] rounded-t-[20px] shadow-[0_-8px_28px_-12px_rgb(0_0_0/0.18)]"
						: "rounded-xl border",
					className
				)}
			>
				{fixed && floatingAction && !expanded ? (
					<div className="absolute right-4 bottom-full mb-3 flex">{floatingAction}</div>
				) : null}
				{fixed ? (
					<button
						type="button"
						tabIndex={-1}
						aria-hidden="true"
						className="flex h-6 w-full shrink-0 touch-none items-center justify-center pt-2"
						{...gestureHandlers}
					>
						<span className="bg-foreground/80 h-1.5 w-10 rounded-full" />
					</button>
				) : null}
				<button
					type="button"
					aria-expanded={expanded}
					aria-controls={bodyId}
					data-testid="ien-peek-sheet-header"
					className={cn(
						"focus-visible:ring-ring flex min-h-16 w-full shrink-0 items-center gap-3 px-4 pt-1.5 pb-2 text-left outline-none focus-visible:ring-2",
						fixed && "touch-none",
						!fixed && "py-2.5"
					)}
					{...gestureHandlers}
				>
					<IenSheetTile tone={tone} size="lg" />
					<span className="min-w-0 flex-1">
						<span className="block truncate text-[15px] font-semibold tracking-tight">{title}</span>
						{meta ? (
							<span className="text-muted-foreground mt-0.5 block truncate text-[12.5px]">
								{meta}
							</span>
						) : null}
					</span>
					<span className="text-muted-foreground flex size-11 shrink-0 items-center justify-center">
						<HugeiconsIcon
							icon={expanded ? ArrowDown01Icon : ArrowUp01Icon}
							strokeWidth={2}
							className="size-5"
							aria-hidden
						/>
						<span className="sr-only">{expanded ? "Collapse" : "Expand"}</span>
					</span>
				</button>
				<div
					id={bodyId}
					hidden={!expanded}
					data-testid="ien-peek-sheet-body"
					className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-2"
				>
					{expanded ? children : null}
				</div>
				{footer ? (
					<div
						data-testid="ien-peek-sheet-footer"
						className={cn(
							"bg-card shrink-0 border-t px-4 pt-2.5",
							fixed ? "pb-[max(1.5rem,env(safe-area-inset-bottom))]" : "rounded-b-xl pb-3"
						)}
					>
						{footer}
					</div>
				) : fixed ? (
					<div aria-hidden className="h-[max(1rem,env(safe-area-inset-bottom))] shrink-0" />
				) : null}
			</section>
		</>
	)
}

/** File tile: red file for a document, green checked file once notarized. */
export function IenSheetTile({
	tone = "document",
	size = "md",
}: {
	tone?: "document" | "notarized"
	size?: "md" | "lg"
}) {
	return (
		<span
			aria-hidden
			className={cn(
				"flex shrink-0 items-center justify-center border",
				size === "lg" ? "size-11 rounded-[10px]" : "h-11 w-10 rounded-[9px]",
				tone === "notarized"
					? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
					: "bg-background text-destructive"
			)}
		>
			<HugeiconsIcon
				icon={tone === "notarized" ? FileValidationIcon : File01Icon}
				strokeWidth={1.8}
				className="size-5"
			/>
		</span>
	)
}

/** Small pill used on sheet rows: neutral, green (done) or primary. */
export function IenSheetChip({
	tone = "neutral",
	icon,
	children,
}: {
	tone?: "neutral" | "ok" | "primary"
	icon?: React.ReactNode
	children: React.ReactNode
}) {
	return (
		<span
			className={cn(
				"inline-flex h-[22px] shrink-0 items-center gap-1 rounded-full border px-2 text-[11px] font-semibold whitespace-nowrap",
				tone === "ok"
					? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
					: tone === "primary"
						? "border-primary/30 bg-primary/10 text-primary"
						: "bg-secondary text-secondary-foreground"
			)}
		>
			{icon}
			{children}
		</span>
	)
}

/** One document in a sheet body: tile, name, a sub line and chips, separated by a rule. */
export function IenSheetDocumentRow({
	title,
	sub,
	chips,
	tone = "document",
	"data-testid": testId,
}: {
	"title": string
	"sub"?: React.ReactNode
	"chips"?: React.ReactNode
	"tone"?: "document" | "notarized"
	"data-testid"?: string
}) {
	return (
		<div data-testid={testId} className="flex items-start gap-3 border-t py-3">
			<IenSheetTile tone={tone} />
			<div className="min-w-0 flex-1">
				<p className="text-[15px] leading-snug font-semibold tracking-tight break-all">{title}</p>
				{sub ? (
					<p className="text-muted-foreground mt-0.5 text-[12.5px] leading-snug">{sub}</p>
				) : null}
				{chips ? <div className="mt-2 flex flex-wrap gap-1.5">{chips}</div> : null}
			</div>
		</div>
	)
}

/** Two equal buttons under a separator (e.g. Preview and Download inside the sheet). */
export function IenSheetActionPair({ children }: { children: React.ReactNode }) {
	return <div className="grid grid-cols-2 gap-2.5 border-t pt-3 pb-1">{children}</div>
}

/** Round QChat-style FAB used on the peek sheets. */
export function IenSheetFab({
	label,
	icon,
	onClick,
	children,
	"data-testid": testId,
}: {
	"label": string
	"icon": React.ReactNode
	"onClick": () => void
	"children"?: React.ReactNode
	"data-testid"?: string
}) {
	return (
		<Button
			type="button"
			size="icon"
			aria-label={label}
			data-testid={testId}
			className="bg-primary text-primary-foreground relative size-14 rounded-full shadow-[0_4px_14px_rgb(0_0_0/0.25)]"
			onClick={onClick}
		>
			{icon}
			{children}
		</Button>
	)
}
