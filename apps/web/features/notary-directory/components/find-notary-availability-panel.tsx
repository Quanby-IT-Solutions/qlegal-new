"use client"

import * as React from "react"
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import { cn } from "@/core/lib/utils"
import {
	ensureSampleDaysInSchedule,
	formatFullDateLabel,
	formatTimeAmPm,
	formatWeekRangeLabel,
	getAvailableSlotsForDate,
	getSampleWeekColumns,
	getSampleWeekSchedule,
	isSameLocalDay,
	shiftWeekStart,
	toDateKey,
	type EnpSampleWeekSchedule,
} from "@/features/profile/lib/enp-sample-schedule"

/** ~6 slot pills visible before each day column scrolls. */
const DAY_SLOTS_SCROLL_MAX_HEIGHT = "max-h-[13.5rem]"

interface FindNotaryAvailabilityPanelProps {
	/** Stable id so each notary can get a distinct sample week offset. */
	notaryId: string
	/** When false, time slots cannot be booked — dates remain browsable. */
	interactive?: boolean
	className?: string
	onSelectedSlotChange?: (
		slot: { dateKey: string; time: string; date: Date } | null
	) => void
}

function seedOffsetDays(notaryId: string): number {
	let hash = 0
	for (let i = 0; i < notaryId.length; i++) {
		hash = (hash * 31 + notaryId.charCodeAt(i)) >>> 0
	}
	return hash % 7
}

export function FindNotaryAvailabilityPanel({
	notaryId,
	interactive = true,
	className,
	onSelectedSlotChange,
}: FindNotaryAvailabilityPanelProps) {
	const initialStart = React.useMemo(() => {
		const start = new Date()
		start.setHours(0, 0, 0, 0)
		start.setDate(start.getDate() + seedOffsetDays(notaryId))
		return start
	}, [notaryId])

	const [weekStart, setWeekStart] = React.useState(initialStart)
	const [focusedDate, setFocusedDate] = React.useState(initialStart)
	const [calendarMonth, setCalendarMonth] = React.useState(initialStart)
	const [schedule, setSchedule] = React.useState<EnpSampleWeekSchedule>(() =>
		getSampleWeekSchedule(initialStart)
	)
	const [selected, setSelected] = React.useState<{ dateKey: string; time: string } | null>(null)

	React.useEffect(() => {
		setWeekStart(initialStart)
		setFocusedDate(initialStart)
		setCalendarMonth(initialStart)
		setSchedule(getSampleWeekSchedule(initialStart))
		setSelected(null)
	}, [initialStart])

	React.useEffect(() => {
		if (!interactive) setSelected(null)
	}, [interactive])

	const columns = getSampleWeekColumns(schedule, weekStart, 7)
	const focusedKey = toDateKey(focusedDate)
	const focusedAvailableCount = getAvailableSlotsForDate(schedule, focusedKey).length
	const weekAvailableCount = columns.reduce(
		(sum, column) => sum + column.slots.filter(slot => slot.available).length,
		0
	)
	const weekRangeLabel = formatWeekRangeLabel(weekStart, 7)
	const focusedFullLabel = formatFullDateLabel(focusedDate)

	function updateSelected(next: { dateKey: string; time: string; date: Date } | null) {
		if (!next) {
			setSelected(null)
			onSelectedSlotChange?.(null)
			return
		}
		setSelected({ dateKey: next.dateKey, time: next.time })
		onSelectedSlotChange?.(next)
	}

	function goToWeek(nextStart: Date, focus?: Date) {
		const start = new Date(nextStart.getFullYear(), nextStart.getMonth(), nextStart.getDate())
		const focusDay = focus
			? new Date(focus.getFullYear(), focus.getMonth(), focus.getDate())
			: start
		setWeekStart(start)
		setFocusedDate(focusDay)
		setCalendarMonth(focusDay)
		setSchedule(current => ensureSampleDaysInSchedule(current, start, 7))
		updateSelected(null)
	}

	/** Month arrows on the calendar also move the week strip below. */
	function handleCalendarMonthChange(month: Date) {
		const maxDay = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
		const day = Math.min(focusedDate.getDate(), maxDay)
		const focus = new Date(month.getFullYear(), month.getMonth(), day)
		goToWeek(focus, focus)
	}

	function handleCalendarSelect(date: Date | undefined) {
		if (!date) return
		goToWeek(date, date)
	}

	function handleFocusColumn(date: Date) {
		setFocusedDate(date)
		setCalendarMonth(date)
		updateSelected(null)
	}

	function handleSlotClick(dateKey: string, time: string, available: boolean, columnDate: Date) {
		setFocusedDate(columnDate)
		setCalendarMonth(columnDate)
		if (!interactive || !available) return
		const isSame = selected?.dateKey === dateKey && selected.time === time
		updateSelected(isSame ? null : { dateKey, time, date: columnDate })
	}

	return (
		<div className={cn("space-y-4", className)}>
			<div className="border-border/70 bg-primary/5 rounded-xl border px-3 py-2.5 text-center">
				<p className="text-muted-foreground text-[0.65rem] font-medium tracking-wide uppercase">
					Availability
				</p>
				<p className="text-foreground mt-0.5 text-sm font-semibold tracking-tight sm:text-base">
					{focusedFullLabel}
				</p>
				<p className="text-muted-foreground mt-0.5 text-[0.7rem]">
					{focusedAvailableCount} open slot{focusedAvailableCount === 1 ? "" : "s"} · {weekRangeLabel}
				</p>
			</div>

			<div className="border-border/70 bg-background rounded-xl border p-2 sm:p-3">
				<p className="text-muted-foreground px-1 pb-2 text-center text-[0.65rem] font-medium tracking-wide uppercase">
					{interactive ? "Pick a date" : "Availability calendar"}
				</p>
				<Calendar
					mode="single"
					month={calendarMonth}
					onMonthChange={handleCalendarMonthChange}
					selected={focusedDate}
					onSelect={handleCalendarSelect}
					modifiers={{
						inWeek: date => columns.some(column => isSameLocalDay(column.date, date)),
						hasOpenSlots: date => {
							const key = toDateKey(date)
							const daySlots = schedule[key]
							if (!daySlots) {
								return getAvailableSlotsForDate(
									ensureSampleDaysInSchedule({}, date, 1),
									key
								).length > 0
							}
							return daySlots.some(slot => slot.available)
						},
					}}
					modifiersClassNames={{
						inWeek: "[&_button]:bg-primary/8",
						hasOpenSlots: "[&_button]:font-semibold",
						outside:
							"[&_button]:!bg-border/80 [&_button]:text-muted-foreground [&_button]:hover:!bg-border",
					}}
					className="w-full bg-transparent [--cell-size:--spacing(9)]"
					classNames={{
						root: "w-full",
						months: "relative w-full flex flex-col",
						month: "w-full flex flex-col gap-3",
						nav: "absolute inset-x-0 top-0 z-10 flex w-full items-center justify-between",
						button_previous: "size-8 rounded-md",
						button_next: "size-8 rounded-md",
						month_caption: "flex h-8 w-full items-center justify-center px-10",
						caption_label: "text-sm font-medium",
						table: "w-full border-collapse",
						weekdays: "flex w-full",
						weekday:
							"flex-1 text-muted-foreground rounded-(--cell-radius) text-[0.7rem] font-normal select-none",
						week: "mt-1.5 flex w-full",
						day: "group/day relative aspect-square w-full flex-1 p-0 text-center select-none",
						outside: "bg-border/70 text-muted-foreground",
					}}
				/>
				<p className="text-muted-foreground px-1 pt-1 pb-0.5 text-center text-[0.65rem]">
					{interactive
						? "Highlighted days are in the week below. Sample availability only."
						: "Tap a date to preview open times. Press Book Now to select a slot."}
				</p>
			</div>

			<div className="min-w-0 space-y-2">
				<div className="flex items-center justify-between gap-2">
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						aria-label="Previous week"
						onClick={() => goToWeek(shiftWeekStart(weekStart, -1))}
					>
						<HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} className="size-4" />
					</Button>
					<p className="text-muted-foreground text-center text-[0.7rem]">
						<span className="text-foreground font-medium">{weekRangeLabel}</span>
						<br />
						{weekAvailableCount} open slots this week · sample data
					</p>
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						aria-label="Next week"
						onClick={() => goToWeek(shiftWeekStart(weekStart, 1))}
					>
						<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-4" />
					</Button>
				</div>

				<div className="bg-muted/40 overflow-x-auto rounded-xl p-2.5 sm:p-3">
					<div className="grid min-w-[36rem] grid-cols-7 gap-1.5 sm:gap-2">
						{columns.map(column => {
							const isFocused = column.dateKey === focusedKey

							return (
								<div
									key={column.dateKey}
									className={cn(
										"min-w-0 space-y-1.5 rounded-lg p-0.5 transition-colors",
										isFocused && "bg-primary/8 ring-primary/25 ring-1"
									)}
								>
									<button
										type="button"
										onClick={() => handleFocusColumn(column.date)}
										className={cn(
											"hover:bg-background/80 w-full rounded-md px-0.5 py-1 text-center transition-colors",
											isFocused && "bg-background shadow-sm"
										)}
									>
										<p
											className={cn(
												"text-[0.6rem] font-semibold tracking-wide uppercase",
												isFocused ? "text-primary" : "text-muted-foreground"
											)}
										>
											{column.weekdayLabel}
										</p>
										<p
											className={cn(
												"tabular-nums",
												isFocused
													? "text-foreground text-sm font-bold"
													: "text-foreground text-xs font-semibold"
											)}
										>
											{column.dateLabel}
										</p>
									</button>

									<ul
										className={cn(
											"flex list-none flex-col gap-1 overflow-y-auto overscroll-contain",
											DAY_SLOTS_SCROLL_MAX_HEIGHT,
											isFocused
												? "pr-0.5 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-foreground/25 [&::-webkit-scrollbar-track]:bg-transparent"
												: "[-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
										)}
									>
										{column.slots.map(slot => {
											const isSelected =
												selected?.dateKey === column.dateKey && selected.time === slot.time

											return (
												<li key={slot.time}>
													<button
														type="button"
														disabled={!interactive || !slot.available}
														onClick={() =>
															handleSlotClick(
																column.dateKey,
																slot.time,
																slot.available,
																column.date
															)
														}
														aria-pressed={interactive ? isSelected : undefined}
														aria-label={`${formatFullDateLabel(column.date)} at ${formatTimeAmPm(slot.time)}${
															slot.available ? ", available" : ", unavailable"
														}`}
														className={cn(
															"flex h-7 w-full items-center justify-center rounded-full px-0.5 text-[0.6rem] font-medium tabular-nums transition-colors sm:text-[0.65rem]",
															slot.available
																? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-100"
																: "cursor-default bg-rose-100/90 text-rose-700/90 dark:bg-rose-500/15 dark:text-rose-300/90",
															interactive &&
																slot.available &&
																"hover:bg-emerald-200/90 dark:hover:bg-emerald-500/30",
															!interactive && "cursor-default",
															isSelected &&
																"bg-primary text-primary-foreground hover:bg-primary ring-primary/30 ring-2 ring-offset-1"
														)}
													>
														{formatTimeAmPm(slot.time)}
													</button>
												</li>
											)
										})}
									</ul>
								</div>
							)
						})}
					</div>
				</div>

				{interactive && selected ? (
					<p className="text-muted-foreground text-center text-[0.7rem]">
						Selected:{" "}
						<span className="text-foreground font-medium">
							{formatFullDateLabel(
								columns.find(c => c.dateKey === selected.dateKey)?.date ?? focusedDate
							)}{" "}
							· {formatTimeAmPm(selected.time)}
						</span>
					</p>
				) : (
					<p className="text-muted-foreground flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-[0.7rem]">
						<span className="inline-flex items-center gap-1.5">
							<span className="size-2.5 rounded-full bg-emerald-400" aria-hidden />
							Available
						</span>
						<span className="inline-flex items-center gap-1.5">
							<span className="size-2.5 rounded-full bg-rose-400" aria-hidden />
							Occupied / unavailable
						</span>
					</p>
				)}
			</div>
		</div>
	)
}
