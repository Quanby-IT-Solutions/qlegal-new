"use client"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import type { ClientAppointmentsLayout } from "@/features/appointments/lib/client-appointments-layout"

function ListLayoutIcon({ className }: { className?: string }) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			className={cn("size-4", className)}
			aria-hidden
		>
			<path d="M4 6h16M4 12h16M4 18h16" />
		</svg>
	)
}

function GridLayoutIcon({ className }: { className?: string }) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			className={cn("size-4", className)}
			aria-hidden
		>
			<rect x="3" y="3" width="7" height="7" rx="1" />
			<rect x="14" y="3" width="7" height="7" rx="1" />
			<rect x="3" y="14" width="7" height="7" rx="1" />
			<rect x="14" y="14" width="7" height="7" rx="1" />
		</svg>
	)
}

function CalendarLayoutIcon({ className }: { className?: string }) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			className={cn("size-4", className)}
			aria-hidden
		>
			<rect x="3" y="4" width="18" height="18" rx="2" />
			<path d="M16 2v4M8 2v4M3 10h18" />
		</svg>
	)
}

export function ClientAppointmentsLayoutToggle({
	layout,
	onChange,
	showCalendar = false,
	showGrid = true,
}: {
	layout: ClientAppointmentsLayout
	onChange: (layout: ClientAppointmentsLayout) => void
	/** Calendar view is for the Appointments tab only. */
	showCalendar?: boolean
	/** Card/grid layout — principal views use this; ENP sessions use list + calendar. */
	showGrid?: boolean
}) {
	const effectiveLayout =
		(!showCalendar && layout === "calendar") || (!showGrid && layout === "grid")
			? ("list" as const)
			: layout

	return (
		<div
			className="border-input bg-muted/30 flex shrink-0 items-center gap-0.5 rounded-lg border p-0.5"
			role="group"
			aria-label="Appointments layout"
		>
			{showCalendar ? (
				<Button
					type="button"
					size="icon-sm"
					variant={effectiveLayout === "calendar" ? "secondary" : "ghost"}
					className="size-8"
					onClick={() => onChange("calendar")}
					aria-label="Calendar view"
					aria-pressed={effectiveLayout === "calendar"}
					title="Calendar view"
				>
					<CalendarLayoutIcon />
				</Button>
			) : null}
			<Button
				type="button"
				size="icon-sm"
				variant={effectiveLayout === "list" ? "secondary" : "ghost"}
				className="size-8"
				onClick={() => onChange("list")}
				aria-label="List view"
				aria-pressed={effectiveLayout === "list"}
				title="List view"
			>
				<ListLayoutIcon />
			</Button>
			{showGrid ? (
				<Button
					type="button"
					size="icon-sm"
					variant={effectiveLayout === "grid" ? "secondary" : "ghost"}
					className="size-8"
					onClick={() => onChange("grid")}
					aria-label="Card view"
					aria-pressed={effectiveLayout === "grid"}
					title="Card view"
				>
					<GridLayoutIcon />
				</Button>
			) : null}
		</div>
	)
}
