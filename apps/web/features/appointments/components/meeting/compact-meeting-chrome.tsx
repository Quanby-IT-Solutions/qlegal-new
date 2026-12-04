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

/** Bottom tab bar: 44px+ targets, live badges, safe-area aware. Compact layout only. */
export function CompactTabBar({ items }: { items: CompactTabItem[] }) {
	return (
		<nav
			data-slot="meeting-compact-tabbar"
			aria-label="Session panels"
			className="bg-background border-border/70 flex h-14 shrink-0 items-stretch border-t landscape:h-11"
		>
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
						"relative flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset landscape:flex-row landscape:gap-1.5",
						item.active ? "text-primary" : "text-muted-foreground hover:text-foreground",
						"disabled:opacity-40"
					)}
				>
					{item.active ? (
						<span
							aria-hidden
							className="bg-primary absolute inset-x-[22%] top-0 h-0.5 rounded-b-full"
						/>
					) : null}
					<span className="relative">
						<HugeiconsIcon icon={item.icon} className="size-[1.375rem]" strokeWidth={1.8} />
						{item.badge ? (
							<BadgeMark badge={item.badge} className="absolute -top-1.5 left-3.5" />
						) : null}
					</span>
					<span className="max-w-full truncate px-0.5 leading-tight">{item.label}</span>
				</button>
			))}
		</nav>
	)
}

export type CompactPanelSegment = {
	key: string
	label: string
	badge?: CompactBadge
}

/** White docked panel: drag-handle style toggle, Docs | Chat | People switch, expand/close. */
export function CompactPanelFrame({
	segments,
	activeKey,
	onSelect,
	title,
	state,
	onToggleExpanded,
	onClose,
	children,
}: {
	segments: CompactPanelSegment[]
	activeKey: string
	onSelect: (key: string) => void
	/** Shown instead of a selected segment for panels opened from More (Payment, Recordings). */
	title?: string
	state: CompactPanelState
	onToggleExpanded: () => void
	onClose: () => void
	children: React.ReactNode
}) {
	const expanded = state === "expanded"
	return (
		<section
			data-slot="meeting-compact-panel-frame"
			aria-label={title ?? segments.find(s => s.key === activeKey)?.label ?? "Session panel"}
			className="bg-background text-foreground flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-t-2xl font-sans"
		>
			<button
				type="button"
				onClick={onToggleExpanded}
				aria-label={expanded ? "Show more video" : "Expand panel"}
				className="flex h-4 shrink-0 items-center justify-center focus-visible:outline-none"
			>
				<span aria-hidden className="bg-muted-foreground/30 h-1 w-10 rounded-full" />
			</button>
			<div className="flex shrink-0 items-center gap-1 px-2 pb-1.5">
				<div
					role="tablist"
					aria-label="Panel"
					className="bg-muted flex min-w-0 flex-1 gap-0.5 rounded-lg p-0.5"
				>
					{segments.map(segment => {
						const on = !title && segment.key === activeKey
						return (
							<button
								key={segment.key}
								type="button"
								role="tab"
								aria-selected={on}
								data-segment={segment.key}
								onClick={() => onSelect(segment.key)}
								className={cn(
									"flex h-9 min-w-0 flex-1 items-center justify-center gap-1 rounded-md px-1 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none",
									on
										? "bg-background text-primary shadow-sm"
										: "text-muted-foreground hover:text-foreground"
								)}
							>
								<span className="truncate">{segment.label}</span>
								{segment.badge && !on ? <BadgeMark badge={segment.badge} /> : null}
							</button>
						)
					})}
				</div>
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
			{title ? (
				<p className="text-foreground shrink-0 px-3 pb-1 text-xs font-semibold">{title}</p>
			) : null}
			<div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1.5">{children}</div>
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
