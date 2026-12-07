"use client"

import * as React from "react"
import {
	ArrowExpand01Icon,
	ArrowShrink01Icon,
	Cancel01Icon,
	Clock01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/core/components/ui/sheet"
import { cn } from "@/core/lib/utils"

import type { CompactPanelState } from "./meeting-compact-stage"
import { LOW_TIME_SECONDS, useMeetingSecondsLeft } from "./meeting-ren-countdown"

/**
 * Presentational pieces of the compact (below lg) live session: bottom tab bar, docked panel
 * header, contextual action strip and action sheets. `AppointmentMeetingContent` owns all
 * state and handlers; nothing here talks to the API.
 */

type IconSvgElement = React.ComponentProps<typeof HugeiconsIcon>["icon"]

export type CompactBadge =
	| { kind: "count"; value: number; tone?: "red" | "amber" | "navy" | "slate" }
	| { kind: "dot"; tone: "emerald" | "amber" }
	| { kind: "alert" }

const badgeToneClassName = {
	red: "bg-red-600 text-white",
	amber: "bg-amber-500 text-white",
	navy: "bg-primary text-primary-foreground",
	slate: "bg-slate-500 text-white",
} as const

function BadgeMark({ badge, className }: { badge: CompactBadge; className?: string }) {
	if (badge.kind === "dot") {
		return (
			<span
				aria-hidden
				className={cn(
					"ring-background size-2.5 rounded-full ring-2",
					badge.tone === "emerald" ? "bg-emerald-500" : "bg-amber-500",
					className
				)}
			/>
		)
	}
	if (badge.kind === "alert") {
		return (
			<span
				aria-hidden
				className={cn(
					"ring-background flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[0.625rem] leading-none font-bold text-white ring-2",
					className
				)}
			>
				!
			</span>
		)
	}
	if (badge.value <= 0) return null
	return (
		<span
			aria-hidden
			className={cn(
				"ring-background flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.625rem] leading-none font-bold tabular-nums ring-2",
				badgeToneClassName[badge.tone ?? "red"],
				className
			)}
		>
			{badge.value > 99 ? "99+" : badge.value}
		</span>
	)
}

function badgeLabel(badge: CompactBadge | undefined): string {
	if (!badge) return ""
	if (badge.kind === "count") return badge.value > 0 ? ` (${badge.value})` : ""
	if (badge.kind === "alert") return " (action needed)"
	return ""
}

export type CompactTabItem = {
	key: string
	label: string
	icon: IconSvgElement
	badge?: CompactBadge
	active?: boolean
	disabled?: boolean
	title?: string
	onSelect: () => void
}

/** CSS variable (on the fixed compact shell) holding the distance from the tab bar top to the shell bottom. */
export const COMPACT_TABBAR_INSET_VAR = "--compact-tabbar-inset"

/**
 * Publishes the tab bar's offset from the bottom of the fixed compact shell, so the bottom sheet
 * and its backdrop can stop exactly at the tab bar (it follows the iOS keyboard / visual viewport).
 */
function useTabBarInsetVar(navRef: React.RefObject<HTMLElement | null>) {
	React.useLayoutEffect(() => {
		const nav = navRef.current
		if (!nav || typeof window === "undefined") return undefined
		let shell: HTMLElement | null = nav.parentElement
		while (shell && getComputedStyle(shell).position !== "fixed") shell = shell.parentElement
		const target = shell ?? document.documentElement
		const sync = () => {
			const bottom = shell ? shell.getBoundingClientRect().bottom : window.innerHeight
			const inset = Math.max(0, Math.round(bottom - nav.getBoundingClientRect().top))
			target.style.setProperty(COMPACT_TABBAR_INSET_VAR, `${inset}px`)
		}
		sync()
		const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(sync)
		observer?.observe(nav)
		if (shell) observer?.observe(shell)
		const viewport = window.visualViewport
		viewport?.addEventListener("resize", sync)
		viewport?.addEventListener("scroll", sync)
		window.addEventListener("resize", sync)
		return () => {
			observer?.disconnect()
			viewport?.removeEventListener("resize", sync)
			viewport?.removeEventListener("scroll", sync)
			window.removeEventListener("resize", sync)
			target.style.removeProperty(COMPACT_TABBAR_INSET_VAR)
		}
	}, [navRef])
}

/**
 * Bottom tab bar: 44px+ targets, live badges, safe-area aware. Compact layout only.
 *
 * The bar is full-bleed (it cancels the compact shell's side padding) and owns the bottom
 * safe-area padding, so a docked panel above it and the bar read as one surface. While a panel
 * is `joined` the full-width top border becomes a short inset hairline.
 */
export function CompactTabBar({ items, joined = false }: { items: CompactTabItem[]; joined?: boolean }) {
	const navRef = React.useRef<HTMLElement>(null)
	useTabBarInsetVar(navRef)
	return (
		<nav
			ref={navRef}
			data-slot="meeting-compact-tabbar"
			data-joined={joined ? "true" : undefined}
			aria-label="Session panels"
			className={cn(
				"bg-background border-border/70 relative -ml-[max(0.5rem,env(safe-area-inset-left))] -mr-[max(0.5rem,env(safe-area-inset-right))] flex h-[calc(3.5rem+max(0.5rem,env(safe-area-inset-bottom)))] shrink-0 items-stretch pr-[env(safe-area-inset-right)] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] landscape:h-[calc(2.75rem+max(0.5rem,env(safe-area-inset-bottom)))]",
				!joined && "border-t"
			)}
		>
			{joined ? (
				<span
					aria-hidden
					data-slot="meeting-compact-tabbar-hairline"
					className="bg-border/70 pointer-events-none absolute inset-x-4 top-0 h-px"
				/>
			) : null}
			{items.map(item => (
				<button
					key={item.key}
					type="button"
					data-tab={item.key}
					aria-pressed={item.active ?? false}
					aria-label={`${item.label}${badgeLabel(item.badge)}`}
					title={item.title ?? item.label}
					disabled={item.disabled}
					onClick={item.onSelect}
					className={cn(
						"relative flex min-h-11 min-w-11 flex-1 items-center justify-center text-[0.6875rem] font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
						item.active ? "text-primary" : "text-muted-foreground hover:text-foreground",
						"disabled:opacity-40"
					)}
				>
					<span
						className={cn(
							"flex max-w-full flex-col items-center justify-center gap-0.5 rounded-xl px-3.5 py-1 transition-colors landscape:flex-row landscape:gap-1.5 landscape:py-0.5",
							item.active && "bg-primary/10"
						)}
					>
						<span className="relative">
							<HugeiconsIcon icon={item.icon} className="size-[1.375rem]" strokeWidth={1.8} />
							{item.badge ? (
								<BadgeMark badge={item.badge} className="absolute -top-1.5 left-3.5" />
							) : null}
						</span>
						<span className="max-w-full truncate px-0.5 leading-tight">{item.label}</span>
					</span>
				</button>
			))}
		</nav>
	)
}

/** Drag distance (px) on the sheet header that counts as a swipe up (expand) or down (close). */
const SHEET_DRAG_THRESHOLD_PX = 40

type CompactPanelHeaderSlots = { subtitle: HTMLElement | null; actions: HTMLElement | null }

const CompactPanelHeaderSlotsContext = React.createContext<CompactPanelHeaderSlots | null>(null)

/**
 * DOM slots inside the compact panel header (a sub-line under the title and an actions area
 * before Close). A panel can portal small, data-dependent bits into them (for example the
 * document count and Upload) without owning the header. `null` outside a `CompactPanelFrame`.
 */
export function useCompactPanelHeaderSlots(): CompactPanelHeaderSlots | null {
	return React.useContext(CompactPanelHeaderSlotsContext)
}

/**
 * White panel shown as the compact bottom sheet (portrait) or the right-side drawer (landscape).
 * The bottom tab bar is the only switcher, so the header is just a drag handle, the title of the
 * active tab, expand/collapse and close. Drag the header down to close, up to expand.
 * A `docked` panel (Documents) has one fixed height: no expand button, an inert handle, and
 * swipe up does nothing (swipe down and Close still dismiss it).
 * Focus moves into the panel when it opens and back to the opener when it closes; Escape closes.
 */
export function CompactPanelFrame({
	title,
	icon,
	state,
	onToggleExpanded,
	onClose,
	children,
}: {
	/** Active tab or More panel name: Documents, Chat, People, Payment, Recordings. */
	title: string
	/** Same icon as the active tab, shown in a chip so the sheet and the tab bar echo each other. */
	icon?: IconSvgElement
	state: CompactPanelState
	onToggleExpanded: () => void
	onClose: () => void
	children: React.ReactNode
}) {
	const expanded = state === "expanded"
	const docked = state === "docked"
	const open = state !== "closed"
	const titleId = React.useId()
	const [subtitleEl, setSubtitleEl] = React.useState<HTMLElement | null>(null)
	const [actionsEl, setActionsEl] = React.useState<HTMLElement | null>(null)
	const headerSlots = React.useMemo(
		() => ({ subtitle: subtitleEl, actions: actionsEl }),
		[subtitleEl, actionsEl]
	)
	const sectionRef = React.useRef<HTMLElement>(null)
	const dragStartY = React.useRef<number | null>(null)
	const suppressHandleClick = React.useRef(false)
	const actions = React.useRef({ onClose, onToggleExpanded, expanded, docked })
	React.useLayoutEffect(() => {
		actions.current = { onClose, onToggleExpanded, expanded, docked }
	})

	React.useEffect(() => {
		if (!open) return undefined
		const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
		const section = sectionRef.current
		section?.focus({ preventScroll: true })
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || event.defaultPrevented) return
			// An open dialog or action sheet handles its own Escape first.
			if (document.querySelector('[role="dialog"][data-state="open"]')) return
			actions.current.onClose()
		}
		document.addEventListener("keydown", onKeyDown)
		return () => {
			document.removeEventListener("keydown", onKeyDown)
			const active = document.activeElement
			const focusWasInside =
				active === null || active === document.body || Boolean(section?.contains(active))
			if (opener?.isConnected && focusWasInside) opener.focus({ preventScroll: true })
		}
	}, [open])

	function onHeaderPointerDown(event: React.PointerEvent<HTMLDivElement>) {
		const target = event.target as HTMLElement
		if (target.closest("button:not([data-sheet-handle])")) return
		dragStartY.current = event.clientY
		const finish = (end: PointerEvent) => {
			window.removeEventListener("pointerup", finish)
			window.removeEventListener("pointercancel", finish)
			const start = dragStartY.current
			dragStartY.current = null
			if (start === null || end.type === "pointercancel") return
			const delta = end.clientY - start
			if (Math.abs(delta) > SHEET_DRAG_THRESHOLD_PX) {
				// A drag ending on the handle may also fire a click; ignore that one click only.
				suppressHandleClick.current = true
				window.setTimeout(() => {
					suppressHandleClick.current = false
				}, 400)
			}
			if (delta > SHEET_DRAG_THRESHOLD_PX) {
				actions.current.onClose()
			} else if (delta < -SHEET_DRAG_THRESHOLD_PX) {
				if (!actions.current.expanded && !actions.current.docked) actions.current.onToggleExpanded()
			}
		}
		window.addEventListener("pointerup", finish)
		window.addEventListener("pointercancel", finish)
	}

	return (
		<section
			ref={sectionRef}
			tabIndex={-1}
			data-slot="meeting-compact-panel-frame"
			role="dialog"
			aria-modal="false"
			aria-labelledby={titleId}
			className="bg-background text-foreground flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-t-2xl font-sans outline-none"
		>
			<CompactPanelHeaderSlotsContext.Provider value={headerSlots}>
				<div
					data-slot="meeting-compact-sheet-header"
					className="shrink-0 touch-none select-none"
					onPointerDown={onHeaderPointerDown}
				>
					{docked ? (
						<div aria-hidden className="flex h-4 w-full items-center justify-center">
							<span className="bg-muted-foreground/30 h-1 w-10 rounded-full" />
						</div>
					) : (
						<button
							type="button"
							data-sheet-handle
							onClick={() => {
								if (suppressHandleClick.current) {
									suppressHandleClick.current = false
									return
								}
								onToggleExpanded()
							}}
							aria-label={expanded ? "Collapse panel" : "Expand panel"}
							className="flex h-4 w-full items-center justify-center focus-visible:outline-none [&:focus-visible>span]:ring-2"
						>
							<span aria-hidden className="bg-muted-foreground/30 h-1 w-10 rounded-full" />
						</button>
					)}
					<div className="flex min-h-12 items-center gap-2 ps-3 pe-2 pb-1">
						{icon ? (
							<span
								aria-hidden
								data-slot="meeting-compact-sheet-icon"
								className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-lg"
							>
								<HugeiconsIcon icon={icon} className="size-[1.125rem]" strokeWidth={1.8} />
							</span>
						) : null}
						<div className="min-w-0 flex-1">
							<h2
								id={titleId}
								data-slot="meeting-compact-sheet-title"
								className="text-foreground truncate text-[0.9375rem] leading-tight font-semibold"
							>
								{title}
							</h2>
							<div
								ref={setSubtitleEl}
								data-slot="meeting-compact-sheet-subtitle"
								className="text-muted-foreground empty:hidden text-xs leading-tight"
							/>
						</div>
						<div
							ref={setActionsEl}
							data-slot="meeting-compact-sheet-actions"
							className="flex shrink-0 items-center empty:hidden"
						/>
						{docked ? null : (
							<button
								type="button"
								onClick={onToggleExpanded}
								aria-label={expanded ? "Collapse panel" : "Expand panel"}
								title={expanded ? "Collapse" : "Expand"}
								className="text-muted-foreground hover:bg-muted flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
							>
								<HugeiconsIcon
									icon={expanded ? ArrowShrink01Icon : ArrowExpand01Icon}
									className="size-5"
								/>
							</button>
						)}
						<button
							type="button"
							onClick={onClose}
							aria-label="Close panel"
							title="Close"
							className="text-muted-foreground hover:bg-muted flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
						>
							<HugeiconsIcon icon={Cancel01Icon} className="size-5" />
						</button>
					</div>
				</div>
				<div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden overscroll-contain px-1.5 [&_[data-slot=tabs-content]]:overscroll-contain">
					{children}
				</div>
			</CompactPanelHeaderSlotsContext.Provider>
		</section>
	)
}

const stripToneClassName = {
	gold: "border-amber-300 bg-amber-50 text-amber-950",
	navy: "border-transparent bg-primary text-primary-foreground",
	amber: "border-amber-400 bg-amber-50 text-amber-950",
} as const

const stripActionClassName = {
	gold: "bg-white text-primary hover:bg-white/90 border border-amber-200",
	navy: "bg-amber-500 text-white hover:bg-amber-600",
	amber: "bg-primary text-primary-foreground hover:bg-primary/90",
} as const

/** Call-to-action above the controls; only rendered when someone has to act. */
export function CompactActionStrip({
	tone,
	icon,
	title,
	description,
	actionLabel,
	onAction,
	actionDisabled,
	actionTitle,
}: {
	tone: keyof typeof stripToneClassName
	icon: IconSvgElement
	title: string
	description?: string | null
	actionLabel: string
	onAction: () => void
	actionDisabled?: boolean
	actionTitle?: string
}) {
	return (
		<div
			data-slot="meeting-compact-action-strip"
			role="status"
			className={cn(
				"mx-2 mb-1.5 flex min-h-12 shrink-0 items-center gap-2.5 rounded-xl border py-1 pr-1 pl-3 font-sans text-xs shadow-sm",
				stripToneClassName[tone]
			)}
		>
			<HugeiconsIcon icon={icon} className="size-5 shrink-0" strokeWidth={1.8} />
			<div className="min-w-0 flex-1 leading-snug">
				<p className="truncate text-[0.8125rem] font-semibold">{title}</p>
				{description ? <p className="line-clamp-2 opacity-90">{description}</p> : null}
			</div>
			<button
				type="button"
				onClick={onAction}
				disabled={actionDisabled}
				title={actionTitle}
				className={cn(
					"h-11 shrink-0 rounded-lg px-4 text-[0.8125rem] font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60",
					stripActionClassName[tone]
				)}
			>
				{actionLabel}
			</button>
		</div>
	)
}

/**
 * Low-time Extend strip when the booked time is nearly up; otherwise `fallback` (e.g. the
 * ENB waiting strip). Renders nothing for untimed sessions.
 */
export function CompactLowTimeStripOr({
	enabled,
	meetingEndsAt,
	meetingPausedAt,
	onExtend,
	fallback,
}: {
	enabled: boolean
	meetingEndsAt: string | null | undefined
	meetingPausedAt?: string | null | undefined
	onExtend: () => void
	fallback?: React.ReactNode
}) {
	const { remainingSeconds, paused } = useMeetingSecondsLeft(meetingEndsAt, meetingPausedAt)
	const low =
		enabled && !paused && remainingSeconds !== null && remainingSeconds <= LOW_TIME_SECONDS
	if (!low) return <>{fallback ?? null}</>
	const minutes = Math.max(1, Math.ceil((remainingSeconds ?? 0) / 60))
	return (
		<CompactActionStrip
			tone="amber"
			icon={Clock01Icon}
			title={(remainingSeconds ?? 0) <= 0 ? "Time is up" : `${minutes} min left`}
			description="Extend or reschedule"
			actionLabel="Extend"
			onAction={onExtend}
		/>
	)
}

/** Bottom action sheet used by More, Extend and ENB on the compact layout. */
export function CompactActionSheet({
	open,
	onOpenChange,
	title,
	description,
	hideTitle = false,
	children,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	title: string
	description?: string
	hideTitle?: boolean
	children: React.ReactNode
}) {
	return (
		<Sheet open={open} onOpenChange={onOpenChange} disablePointerDismissal={false}>
			<SheetContent
				side="bottom"
				className="max-h-[min(88dvh,44rem)] gap-0 overflow-y-auto overscroll-y-contain rounded-t-2xl px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
			>
				<div aria-hidden className="bg-muted-foreground/30 mx-auto mb-2 h-1 w-10 rounded-full" />
				<SheetTitle className={cn("px-1 text-sm", hideTitle && "sr-only")}>{title}</SheetTitle>
				{description ? (
					<SheetDescription className="px-1 pb-1 text-xs">{description}</SheetDescription>
				) : null}
				<div className="flex flex-col gap-0.5 pt-1">{children}</div>
			</SheetContent>
		</Sheet>
	)
}

export function CompactSheetSection({
	title,
	tone = "default",
	children,
}: {
	title: string
	tone?: "default" | "danger"
	children: React.ReactNode
}) {
	return (
		<div className="flex flex-col gap-0.5 pt-1.5" data-sheet-section={title}>
			<p
				className={cn(
					"px-2 pb-0.5 text-[0.6875rem] font-semibold tracking-wide uppercase",
					tone === "danger" ? "text-red-600" : "text-muted-foreground"
				)}
			>
				{title}
			</p>
			{tone === "danger" ? (
				<div className="flex flex-col gap-0.5 rounded-xl border border-red-200 bg-red-50/70 p-0.5 dark:border-red-500/30 dark:bg-red-500/10">
					{children}
				</div>
			) : (
				children
			)}
		</div>
	)
}

export function CompactSheetItem({
	icon,
	label,
	description,
	onClick,
	disabled,
	destructive = false,
	title,
	bordered = false,
}: {
	icon: IconSvgElement
	label: string
	description?: string | null
	onClick: () => void
	disabled?: boolean
	destructive?: boolean
	title?: string
	bordered?: boolean
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			disabled={disabled}
			title={title}
			className={cn(
				"flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50",
				destructive ? "text-red-600 hover:bg-red-100/60" : "text-foreground hover:bg-muted",
				bordered && "border-border border"
			)}
		>
			<HugeiconsIcon
				icon={icon}
				className={cn("size-5 shrink-0", destructive ? "text-red-600" : "text-muted-foreground")}
				strokeWidth={1.8}
			/>
			<span className="min-w-0 flex-1">
				<span className="block leading-snug">{label}</span>
				{description ? (
					<span
						className={cn(
							"block text-[0.6875rem] leading-snug",
							destructive ? "text-red-600/75" : "text-muted-foreground"
						)}
					>
						{description}
					</span>
				) : null}
			</span>
		</button>
	)
}

/** Small "dismiss" icon button for the compact notice line. */
export function CompactDismissButton({ onClick, label }: { onClick: () => void; label: string }) {
	return (
		<button
			type="button"
			onClick={onClick}
			aria-label={label}
			title={label}
			className="-me-2 flex size-11 shrink-0 items-center justify-center rounded-md opacity-70 hover:opacity-100 focus-visible:ring-2 focus-visible:outline-none"
		>
			<HugeiconsIcon icon={Cancel01Icon} className="size-4" />
		</button>
	)
}
