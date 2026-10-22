"use client"

import * as React from "react"
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { consultationBookingHoldMinutes } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"
import { toDateKeyInZone } from "@/core/lib/to-date-key-in-zone"
import { cn } from "@/core/lib/utils"
import { useEnpOpenSlotsQuery } from "@/features/appointments/api/appointments.hooks"
import type { BookingPurpose } from "@/features/consultation/lib/consultation-booking"

const DAYS_PER_PAGE = 4
const WINDOW_DAYS = 14
const COLLAPSED_ROWS = 4
const DAY_MS = 24 * 60 * 60 * 1000

export interface ConsultationSlotSelection {
	scheduledAtIso: string
	dateLabel: string
	timeLabel: string
	durationMinutes: number
	holdUntilLabel: string
}

interface ConsultationScheduleGridProps {
	enpId: string
	purpose?: BookingPurpose
	onSelectSlot: (slot: ConsultationSlotSelection) => void
}

function formatInZone(date: Date, timeZone: string, options: Intl.DateTimeFormatOptions) {
	return new Intl.DateTimeFormat("en-PH", { timeZone, ...options }).format(date)
}

export function ConsultationScheduleGrid({
	enpId,
	onSelectSlot,
	purpose = "consultation",
}: ConsultationScheduleGridProps) {
	const slotsQ = useEnpOpenSlotsQuery(enpId, { purpose })
	const [page, setPage] = React.useState(0)
	const [expanded, setExpanded] = React.useState(false)
	const [windowStartMs] = React.useState(() => Date.now())

	const timeZone = slotsQ.data?.timeZone ?? "Asia/Manila"
	const durationMinutes = slotsQ.data?.slotDurationMinutes ?? 30
	const holdMinutes = consultationBookingHoldMinutes(durationMinutes)

	const days = React.useMemo(() => {
		const slotsByDay = new Map<string, string[]>()
		for (const iso of slotsQ.data?.slots ?? []) {
			const date = new Date(iso)
			if (Number.isNaN(date.getTime())) continue
			const key = toDateKeyInZone(date, timeZone)
			const list = slotsByDay.get(key)
			if (list) list.push(iso)
			else slotsByDay.set(key, [iso])
		}

		return Array.from({ length: WINDOW_DAYS }, (_, index) => {
			const date = new Date(windowStartMs + index * DAY_MS)
			const key = toDateKeyInZone(date, timeZone)
			return {
				key,
				date,
				slots: (slotsByDay.get(key) ?? []).toSorted(),
			}
		})
	}, [slotsQ.data?.slots, timeZone, windowStartMs])

	const pageCount = Math.ceil(WINDOW_DAYS / DAYS_PER_PAGE)
	const visibleDays = days.slice(page * DAYS_PER_PAGE, page * DAYS_PER_PAGE + DAYS_PER_PAGE)
	const maxRows = Math.max(0, ...visibleDays.map(day => day.slots.length))
	const rowLimit = expanded ? maxRows : Math.min(maxRows, COLLAPSED_ROWS)
	const totalSlots = slotsQ.data?.slots.length ?? 0

	if (slotsQ.isPending) {
		return (
			<div className="grid grid-cols-4 gap-3 p-4" aria-busy="true">
				{Array.from({ length: DAYS_PER_PAGE * 4 }, (_, index) => (
					<Skeleton key={index} className="h-8 rounded-full" />
				))}
			</div>
		)
	}

	if (slotsQ.isError) {
		return (
			<div className="text-muted-foreground flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm">
				<p>
					Could not load this {purpose === "notarization" ? "ENP" : "professional"}&apos;s schedule.
				</p>
				<Button type="button" variant="outline" size="sm" onClick={() => void slotsQ.refetch()}>
					Try again
				</Button>
			</div>
		)
	}

	if (totalSlots === 0) {
		return (
			<div className="text-muted-foreground flex h-full items-center justify-center p-6 text-center text-sm">
				No open {purpose === "notarization" ? "notarization" : "consultation"} slots in the next two
				weeks.
			</div>
		)
	}

	return (
		<div className="flex h-full flex-col gap-2 p-3 sm:p-4">
			<div className="flex items-start gap-1">
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					className="mt-3 shrink-0"
					disabled={page === 0}
					onClick={() => setPage(p => Math.max(0, p - 1))}
					aria-label="Previous days"
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
				</Button>

				<div className="grid min-w-0 flex-1 grid-cols-4 gap-1.5 sm:gap-2">
					{visibleDays.map(day => (
						<div key={day.key} className="flex min-w-0 flex-col items-center gap-1.5">
							<div className="text-center">
								<p className="text-muted-foreground text-xs font-medium">
									{formatInZone(day.date, timeZone, { weekday: "short" })}
								</p>
								<p className="text-foreground text-xs tabular-nums">
									{formatInZone(day.date, timeZone, { month: "2-digit", day: "2-digit" })}
								</p>
							</div>
							{day.slots.length === 0 ? (
								<span className="text-muted-foreground/60 py-1.5 text-xs">—</span>
							) : (
								day.slots.slice(0, rowLimit).map(iso => {
									const date = new Date(iso)
									const timeLabel = formatInZone(date, timeZone, {
										hour: "numeric",
										minute: "2-digit",
									})
									return (
										<button
											key={iso}
											type="button"
											onClick={() =>
												onSelectSlot({
													scheduledAtIso: iso,
													dateLabel: formatInZone(date, timeZone, {
														weekday: "long",
														month: "long",
														day: "numeric",
													}),
													timeLabel,
													durationMinutes,
													holdUntilLabel: formatInZone(
														new Date(date.getTime() + holdMinutes * 60_000),
														timeZone,
														{ hour: "numeric", minute: "2-digit" }
													),
												})
											}
											className={cn(
												"bg-primary/8 text-primary hover:bg-primary hover:text-primary-foreground w-full rounded-full px-1 py-1.5 text-xs font-medium tabular-nums transition-colors",
												"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none"
											)}
										>
											{timeLabel}
										</button>
									)
								})
							)}
						</div>
					))}
				</div>

				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					className="mt-3 shrink-0"
					disabled={page >= pageCount - 1}
					onClick={() => setPage(p => Math.min(pageCount - 1, p + 1))}
					aria-label="Next days"
				>
					<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} />
				</Button>
			</div>

			{maxRows > COLLAPSED_ROWS ? (
				<Button
					type="button"
					variant="ghost"
					size="sm"
					className="mx-auto"
					onClick={() => setExpanded(value => !value)}
				>
					{expanded ? "Show less" : "Show more"}
				</Button>
			) : null}

			<p className="text-muted-foreground mt-auto text-center text-[0.7rem]">
				30-minute start times · 1-hour booking hold · times in {timeZone.replaceAll("_", " ")}
			</p>
		</div>
	)
}

