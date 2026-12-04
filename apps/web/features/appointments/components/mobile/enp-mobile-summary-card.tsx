"use client"

import * as React from "react"
import { ArrowDown01Icon, Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

export type EnpMobileSummaryRow = { label: string; value: React.ReactNode }

function initials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return "?"
	return (
		(parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")
	).toUpperCase()
}

/**
 * ENP phone layout: one card under the title with the schedule (and Reschedule), the
 * booking facts in a two-column grid, and the client. Replaces the "Notarization mode"
 * row and the "Appointment confirmed" block on phones. Layout only; the page passes in
 * its values and the real reschedule handler or inline editor.
 */
export function EnpMobileSummaryCard({
	scheduleLabel,
	rescheduleMode,
	rescheduleOpen = false,
	onReschedule,
	rescheduleContent,
	rows,
	clientName,
	clientPhone,
	layout = "mobile",
}: {
	scheduleLabel: string | null
	/** `inline` toggles {@link rescheduleContent}; `dialog` just calls {@link onReschedule}. */
	rescheduleMode: "inline" | "dialog" | null
	rescheduleOpen?: boolean
	onReschedule?: () => void
	rescheduleContent?: React.ReactNode
	rows: EnpMobileSummaryRow[]
	clientName: string
	clientPhone: string | null | undefined
	/** `desktop`: the facts sit in one row of four columns instead of a 2×2 grid. */
	layout?: "mobile" | "desktop"
}) {
	const desktop = layout === "desktop"
	return (
		<section
			aria-label="Appointment summary"
			className="bg-card min-w-0 overflow-hidden rounded-xl border text-sm shadow-xs"
		>
			{scheduleLabel || rescheduleMode ? (
				<div className="space-y-3 border-b p-4">
					<div className="flex items-start justify-between gap-3">
						<div className="min-w-0">
							<p className="text-muted-foreground flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase">
								<HugeiconsIcon
									icon={Calendar03Icon}
									strokeWidth={1.8}
									className="size-3.5"
									aria-hidden
								/>
								Schedule
							</p>
							{scheduleLabel ? (
								<p className="mt-0.5 text-base font-semibold">{scheduleLabel}</p>
							) : null}
						</div>
						{rescheduleMode ? (
							<Button
								type="button"
								variant="outline"
								className="border-primary/30 text-primary h-11 shrink-0 px-4 text-sm"
								aria-expanded={rescheduleMode === "inline" ? rescheduleOpen : undefined}
								onClick={onReschedule}
							>
								Reschedule
								{rescheduleMode === "inline" ? (
									<HugeiconsIcon
										icon={ArrowDown01Icon}
										strokeWidth={2}
										aria-hidden
										className={cn("size-4 transition-transform", rescheduleOpen && "rotate-180")}
									/>
								) : null}
							</Button>
						) : null}
					</div>
					{rescheduleMode === "inline" && rescheduleOpen && rescheduleContent ? (
						<div data-testid="enp-mobile-reschedule">{rescheduleContent}</div>
					) : null}
				</div>
			) : null}
			{rows.length > 0 ? (
				<dl
					className={cn("grid grid-cols-2", desktop && "border-b")}
					style={
						desktop ? { gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` } : undefined
					}
				>
					{rows.map((row, index) => (
						<div
							key={row.label}
							className={cn(
								"min-w-0 px-4 py-3",
								desktop
									? index < rows.length - 1 && "border-r"
									: [
											"border-b",
											index % 2 === 0 && "border-r",
											index === rows.length - 1 && index % 2 === 0 && "col-span-2 border-r-0",
										]
							)}
						>
							<dt className="text-muted-foreground text-[0.6875rem] font-semibold tracking-wide uppercase">
								{row.label}
							</dt>
							<dd className="mt-0.5 font-semibold break-words">{row.value}</dd>
						</div>
					))}
				</dl>
			) : null}
			<div className="flex items-center gap-3 px-4 py-3">
				<span
					aria-hidden
					className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
				>
					{initials(clientName)}
				</span>
				<div className="min-w-0">
					<p className="truncate font-semibold">{clientName}</p>
					<p className="text-muted-foreground truncate text-xs">
						Client{clientPhone ? ` · ${clientPhone}` : ""}
					</p>
				</div>
			</div>
		</section>
	)
}
