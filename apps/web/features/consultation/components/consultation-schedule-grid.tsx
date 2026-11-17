"use client"

import * as React from "react"
import {
	ArrowLeft01Icon,
	ArrowRight01Icon,
	ArrowRight02Icon,
	Calendar03Icon,
	Clock01Icon,
	Globe02Icon,
	LockIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { consultationBookingHoldMinutes } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"
import { toDateKeyInZone } from "@/core/lib/to-date-key-in-zone"
import { cn } from "@/core/lib/utils"
import { useEnpOpenSlotsQuery } from "@/features/appointments/api/appointments.hooks"
import type { BookingPurpose } from "@/features/consultation/lib/consultation-booking"

const DAYS_PER_PAGE = 3
const WINDOW_DAYS = 14
const COLLAPSED_SLOTS = 12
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

interface ScheduleDay {
	key: string
	date: Date
	slots: string[]
}

function formatInZone(date: Date, timeZone: string, options: Intl.DateTimeFormatOptions) {
	return new Intl.DateTimeFormat("en-PH", { timeZone, ...options }).format(date)
}

/**
 * The selection the grid hands to the booking dialog for one slot. Pure, so a page that reopens
 * the dialog after sign-in builds exactly the same labels from the same open-slots data.
 */
export function buildConsultationSlotSelection(input: {
	iso: string
	timeZone: string
	durationMinutes: number
}): ConsultationSlotSelection {
	const { iso, timeZone, durationMinutes } = input
	const holdMinutes = consultationBookingHoldMinutes(durationMinutes)
	const date = new Date(iso)
	return {
		scheduledAtIso: iso,
		dateLabel: formatInZone(date, timeZone, { weekday: "long", month: "long", day: "numeric" }),
		timeLabel: formatInZone(date, timeZone, { hour: "numeric", minute: "2-digit" }),
		durationMinutes,
		holdUntilLabel: formatInZone(new Date(date.getTime() + holdMinutes * 60_000), timeZone, {
			hour: "numeric",
			minute: "2-digit",
		}),
	}
}

function zoneOffsetLabel(timeZone: string, at: Date) {
	const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "shortOffset" })
		.formatToParts(at)
		.find(item => item.type === "timeZoneName")
	return part?.value ?? ""
}

function firstDayWithSlots(days: ScheduleDay[]) {
	return days.find(day => day.slots.length > 0)?.key ?? days[0]?.key ?? null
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
	const [pickedDayKey, setPickedDayKey] = React.useState<string | null>(null)
	const [selectedIso, setSelectedIso] = React.useState<string | null>(null)

	const timeZone = slotsQ.data?.timeZone ?? "Asia/Manila"
	const durationMinutes = slotsQ.data?.slotDurationMinutes ?? 30
	const sessionLabel = purpose === "notarization" ? "online notarization" : "online consultation"
	const days = React.useMemo<ScheduleDay[]>(() => {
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
	const activeDayKey =
		pickedDayKey && visibleDays.some(day => day.key === pickedDayKey)
			? pickedDayKey
			: firstDayWithSlots(visibleDays)
	const activeDay = visibleDays.find(day => day.key === activeDayKey) ?? null
	const activeSlots = activeDay?.slots ?? []
	const shownSlots = expanded ? activeSlots : activeSlots.slice(0, COLLAPSED_SLOTS)
	const totalSlots = slotsQ.data?.slots.length ?? 0

	const goToPage = (next: number) => {
		setPage(Math.min(pageCount - 1, Math.max(0, next)))
		setPickedDayKey(null)
		setExpanded(false)
	}

	const buildSelection = (iso: string): ConsultationSlotSelection =>
		buildConsultationSlotSelection({ iso, timeZone, durationMinutes })

	if (slotsQ.isPending) {
		return (
			<div className="flex flex-col gap-4 p-5 sm:p-6" aria-busy="true">
				<Skeleton className="h-10 w-2/3 rounded-lg" />
				<div className="grid grid-cols-4 gap-2">
					{Array.from({ length: DAYS_PER_PAGE }, (_, index) => (
						<Skeleton key={index} className="h-20 rounded-xl" />
					))}
				</div>
				<div className="grid grid-cols-4 gap-2">
					{Array.from({ length: 8 }, (_, index) => (
						<Skeleton key={index} className="h-10 rounded-lg" />
					))}
				</div>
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

	const selection = selectedIso ? buildSelection(selectedIso) : null

	return (
		<div className="flex h-full flex-col gap-5 p-5 sm:p-6">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="flex min-w-0 items-start gap-3">
					<HugeiconsIcon
						icon={Calendar03Icon}
						strokeWidth={1.8}
						className="text-primary mt-0.5 size-7 shrink-0"
						aria-hidden
					/>
					<div className="min-w-0">
						<h3 className="text-foreground text-lg font-semibold tracking-tight">
							Select an appointment
						</h3>
						<p className="text-muted-foreground text-sm">
							Choose a date and time for your {sessionLabel} session.
						</p>
					</div>
				</div>
				<p className="text-muted-foreground flex items-center gap-1.5 text-xs">
					<HugeiconsIcon icon={Globe02Icon} strokeWidth={1.8} className="size-4" aria-hidden />
					{timeZone.replaceAll("_", " ")} ({zoneOffsetLabel(timeZone, new Date(windowStartMs))})
				</p>
			</div>

			<div className="flex items-center gap-2">
				<Button
					type="button"
					variant="outline"
					size="icon"
					className="shrink-0 rounded-lg"
					disabled={page === 0}
					onClick={() => goToPage(page - 1)}
					aria-label="Previous days"
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
				</Button>

				<div className="grid min-w-0 flex-1 grid-cols-3 gap-2 sm:gap-3">
					{visibleDays.map(day => {
						const isActive = day.key === activeDayKey
						const hasSlots = day.slots.length > 0
						return (
							<button
								key={day.key}
								type="button"
								disabled={!hasSlots}
								aria-pressed={isActive}
								onClick={() => {
									setPickedDayKey(day.key)
									setExpanded(false)
								}}
								className={cn(
									"flex min-w-0 flex-col items-center rounded-xl border px-1 py-2 text-center transition-colors",
									"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
									isActive
										? "border-primary bg-primary text-primary-foreground shadow-sm"
										: "border-border bg-card hover:border-primary/50",
									!hasSlots && "cursor-not-allowed opacity-50"
								)}
							>
								<span
									className={cn(
										"text-xs",
										isActive ? "text-primary-foreground" : "text-muted-foreground"
									)}
								>
									{formatInZone(day.date, timeZone, { weekday: "short" })}
								</span>
								<span className="text-sm font-semibold tabular-nums sm:text-base">
									{formatInZone(day.date, timeZone, { month: "short", day: "numeric" })}
								</span>
								<span
									className={cn(
										"truncate text-[0.7rem] font-medium",
										isActive
											? "text-primary-foreground"
											: hasSlots
												? "text-emerald-700 dark:text-emerald-300"
												: "text-muted-foreground"
									)}
								>
									{hasSlots ? "Available" : "Unavailable"}
								</span>
							</button>
						)
					})}
				</div>

				<Button
					type="button"
					variant="outline"
					size="icon"
					className="shrink-0 rounded-lg"
					disabled={page >= pageCount - 1}
					onClick={() => goToPage(page + 1)}
					aria-label="Next days"
				>
					<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} />
				</Button>
			</div>

			<div className="space-y-3">
				<div className="flex items-center justify-between gap-2">
					<h4 className="text-foreground text-sm font-semibold">Available times</h4>
					{activeSlots.length > COLLAPSED_SLOTS ? (
						<button
							type="button"
							onClick={() => setExpanded(value => !value)}
							className="text-primary inline-flex items-center gap-1.5 text-xs font-medium underline-offset-4 hover:underline"
						>
							<HugeiconsIcon icon={Clock01Icon} strokeWidth={2} className="size-4" aria-hidden />
							{expanded ? "Show fewer times" : "Show all times"}
						</button>
					) : null}
				</div>

				{shownSlots.length === 0 ? (
					<p className="text-muted-foreground py-4 text-center text-sm">
						No open times on these days. Try the next dates.
					</p>
				) : (
					<div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
						{shownSlots.map(iso => {
							const isSelected = iso === selectedIso
							return (
								<button
									key={iso}
									type="button"
									aria-pressed={isSelected}
									onClick={() => setSelectedIso(iso)}
									className={cn(
										"rounded-lg px-1 py-2.5 text-sm font-medium tabular-nums transition-colors",
										"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
										isSelected
											? "bg-primary text-primary-foreground shadow-sm"
											: "bg-primary/8 text-foreground hover:bg-primary/15"
									)}
								>
									{formatInZone(new Date(iso), timeZone, { hour: "numeric", minute: "2-digit" })}
								</button>
							)
						})}
					</div>
				)}
			</div>

			<div className="border-border/70 mt-auto space-y-3 border-t pt-4">
				{selection ? (
					<div className="bg-muted/60 flex items-center gap-3 rounded-xl px-4 py-3">
						<HugeiconsIcon
							icon={Calendar03Icon}
							strokeWidth={1.8}
							className="text-primary size-6 shrink-0"
							aria-hidden
						/>
						<div className="min-w-0">
							<p className="text-foreground text-sm">
								<span className="font-medium">Selected:</span>{" "}
								<span className="font-semibold">
									{formatInZone(new Date(selection.scheduledAtIso), timeZone, {
										weekday: "short",
										month: "short",
										day: "numeric",
									})}{" "}
									· {selection.timeLabel}
								</span>
							</p>
							<p className="text-muted-foreground text-xs">No booking has been made yet.</p>
						</div>
					</div>
				) : null}

				<Button
					type="button"
					size="lg"
					className="h-12 w-full rounded-xl text-base"
					disabled={!selection}
					onClick={() => {
						if (selection) onSelectSlot(selection)
					}}
				>
					{selection ? "Continue" : "Select a time to continue"}
					{selection ? <HugeiconsIcon icon={ArrowRight02Icon} strokeWidth={2} /> : null}
				</Button>
				<p className="text-muted-foreground flex items-center justify-center gap-1.5 text-xs">
					<HugeiconsIcon icon={LockIcon} strokeWidth={1.8} className="size-3.5" aria-hidden />
					You&apos;ll confirm your details on the next step.
				</p>
			</div>
		</div>
	)
}
