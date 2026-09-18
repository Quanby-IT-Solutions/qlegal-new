"use client"

import * as React from "react"
import { ArrowLeft01Icon, ArrowRight01Icon, Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import {
	countAvailableSlots,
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
	toggleSampleSlotAvailability,
	type EnpSampleWeekSchedule,
} from "@/features/profile/lib/enp-sample-schedule"

/** ~6 slot pills visible before each day column scrolls. */
const DAY_SLOTS_SCROLL_MAX_HEIGHT = "max-h-[13.5rem]"

export function EnpAvailabilityCalendarCard({ className }: { className?: string }) {
	const [weekStart, setWeekStart] = React.useState(() => new Date())
	const [focusedDate, setFocusedDate] = React.useState(() => new Date())
	const [calendarMonth, setCalendarMonth] = React.useState(() => new Date())
	const [schedule, setSchedule] = React.useState<EnpSampleWeekSchedule>(() =>
		getSampleWeekSchedule(new Date())
	)
	const [editing, setEditing] = React.useState(false)
	const [selected, setSelected] = React.useState<{ dateKey: string; time: string } | null>(null)

	const columns = getSampleWeekColumns(schedule, weekStart, 7)
	const focusedKey = toDateKey(focusedDate)
	const focusedAvailableCount = getAvailableSlotsForDate(schedule, focusedKey).length
	const weekAvailableCount = countAvailableSlots(
		Object.fromEntries(columns.map(column => [column.dateKey, column.slots]))
	)
	const weekRangeLabel = formatWeekRangeLabel(weekStart, 7)
	const focusedFullLabel = formatFullDateLabel(focusedDate)

	function goToWeek(nextStart: Date, focus?: Date) {
		const start = new Date(nextStart.getFullYear(), nextStart.getMonth(), nextStart.getDate())
		const focusDay = focus
			? new Date(focus.getFullYear(), focus.getMonth(), focus.getDate())
			: start
		setWeekStart(start)
		setFocusedDate(focusDay)
		setCalendarMonth(focusDay)
		setSchedule(current => ensureSampleDaysInSchedule(current, start, 7))
		setSelected(null)
	}

	function handleCalendarSelect(date: Date | undefined) {
		if (!date) return
		goToWeek(date, date)
	}

	function handleFocusColumn(date: Date) {
		setFocusedDate(date)
		setCalendarMonth(date)
		setSelected(null)
	}

	function handleSlotClick(dateKey: string, time: string, available: boolean, columnDate: Date) {
		setFocusedDate(columnDate)
		setCalendarMonth(columnDate)

		if (editing) {
			setSchedule(current => toggleSampleSlotAvailability(current, dateKey, time))
			setSelected(current =>
				current?.dateKey === dateKey && current.time === time ? null : current
			)
			return
		}

		if (!available) return
		setSelected(current =>
			current?.dateKey === dateKey && current.time === time ? null : { dateKey, time }
		)
	}

	return (
		<Card
			id={tourAnchors.profileScheduleAvailability}
			className={cn("scroll-mt-24", className)}
		>
			<CardHeader>
				<CardTitle className="flex items-center gap-2">
					<HugeiconsIcon
						icon={Calendar03Icon}
						strokeWidth={1.75}
						className="text-primary size-4.5"
						aria-hidden
					/>
					Schedule & Availability
				</CardTitle>
				<CardAction>
					<Button
						variant={editing ? "default" : "outline"}
						size="xs"
						type="button"
						onClick={() => setEditing(value => !value)}
					>
						{editing ? "Done" : "Edit schedule"}
					</Button>
				</CardAction>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="text-center">
					<p className="text-foreground text-base font-semibold tracking-tight">
						Your weekly availability
					</p>
					<p className="text-muted-foreground mt-0.5 text-xs">
						All hours are in your local timezone.
					</p>
				</div>

				{/* Prominent date context */}
				<div className="border-border/70 bg-primary/5 rounded-xl border px-4 py-3 text-center">
					<p className="text-muted-foreground text-[0.7rem] font-medium tracking-wide uppercase">
						Focused day
					</p>
					<p className="text-foreground mt-0.5 text-lg font-semibold tracking-tight sm:text-xl">
						{focusedFullLabel}
					</p>
					<p className="text-muted-foreground mt-1 text-xs">
						{focusedAvailableCount} open slot{focusedAvailableCount === 1 ? "" : "s"} · Week{" "}
						{weekRangeLabel}
					</p>
				</div>

				<div className="flex flex-col gap-4">
					{/* Month calendar for clear month / day / year */}
					<div className="border-border/70 bg-background w-full overflow-hidden rounded-xl border p-2 sm:p-3">
						<p className="text-muted-foreground px-2 pt-1 pb-2 text-center text-[0.7rem] font-medium tracking-wide uppercase">
							Pick a date
						</p>
						<Calendar
							mode="single"
							month={calendarMonth}
							onMonthChange={setCalendarMonth}
							selected={focusedDate}
							onSelect={handleCalendarSelect}
							modifiers={{
								inWeek: date =>
									columns.some(column => isSameLocalDay(column.date, date)),
							}}
							modifiersClassNames={{
								inWeek:
									"[&_button]:bg-primary/10 [&_button]:text-primary [&_button]:font-semibold",
							}}
							className="w-full bg-transparent [--cell-size:--spacing(10)]"
							classNames={{
								root: "w-full",
								months: "w-full flex flex-col",
								month: "w-full flex flex-col gap-4",
								table: "w-full border-collapse",
								weekdays: "flex w-full",
								weekday: "flex-1 text-muted-foreground rounded-(--cell-radius) text-[0.8rem] font-normal select-none",
								week: "mt-2 flex w-full",
								day: "group/day relative aspect-square h-full w-full flex-1 rounded-(--cell-radius) p-0 text-center select-none",
							}}
						/>
						<p className="text-muted-foreground px-2 pt-1 pb-2 text-center text-[0.65rem] leading-relaxed">
							Highlighted days are in the week below. Selecting a date jumps that week.
						</p>
					</div>

					<div className="min-w-0 space-y-3">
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
							<p className="text-muted-foreground text-center text-xs">
								<span className="text-foreground font-medium">{weekRangeLabel}</span>
								<br />
								{editing
									? "Tap a time to mark free or busy (sample only)."
									: `${weekAvailableCount} open slots this week · sample data`}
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

						<div className="bg-muted/40 overflow-x-auto rounded-xl p-3 sm:p-4">
							<div className="grid min-w-[40rem] grid-cols-7 gap-2 sm:gap-3">
								{columns.map(column => {
									const isFocused = column.dateKey === focusedKey

									return (
										<div
											key={column.dateKey}
											className={cn(
												"min-w-0 space-y-2 rounded-lg p-1 transition-colors",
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
														"text-[0.65rem] font-semibold tracking-wide uppercase",
														isFocused ? "text-primary" : "text-muted-foreground"
													)}
												>
													{column.weekdayLabel}
												</p>
												<p
													className={cn(
														"tabular-nums",
														isFocused
															? "text-foreground text-base font-bold"
															: "text-foreground text-sm font-semibold"
													)}
												>
													{column.dateLabel}
												</p>
												<p className="text-muted-foreground text-[0.6rem] tabular-nums">
													{column.date.getFullYear()}
												</p>
											</button>

											<ul
												className={cn(
													"flex list-none flex-col gap-1.5 overflow-y-auto overscroll-contain",
													DAY_SLOTS_SCROLL_MAX_HEIGHT,
													isFocused
														? "pr-0.5 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-foreground/25 [&::-webkit-scrollbar-track]:bg-transparent"
														: "[-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
												)}
											>
												{column.slots.map(slot => {
													const isSelected =
														selected?.dateKey === column.dateKey &&
														selected.time === slot.time
													const canSelect = editing || slot.available

													return (
														<li key={slot.time}>
															<button
																type="button"
																disabled={!canSelect && !editing}
																onClick={() =>
																	handleSlotClick(
																		column.dateKey,
																		slot.time,
																		slot.available,
																		column.date
																	)
																}
																aria-pressed={editing ? slot.available : isSelected}
																aria-label={`${formatFullDateLabel(column.date)} at ${formatTimeAmPm(slot.time)}${
																	slot.available ? ", available" : ", unavailable"
																}`}
																className={cn(
																	"flex h-8 w-full items-center justify-center rounded-full px-1 text-[0.65rem] font-medium tabular-nums transition-colors sm:text-[0.7rem]",
																	slot.available
																		? "bg-slate-200/80 text-slate-800 hover:bg-slate-300/80 dark:bg-slate-700/60 dark:text-slate-100 dark:hover:bg-slate-600/70"
																		: "bg-slate-200/50 text-slate-400 line-through dark:bg-slate-800/50 dark:text-slate-500",
																	isSelected &&
																		"bg-primary text-primary-foreground hover:bg-primary ring-primary/30 no-underline ring-2 ring-offset-1",
																	editing &&
																		!slot.available &&
																		"hover:bg-slate-300/60 hover:text-slate-600 hover:no-underline dark:hover:bg-slate-700/50 dark:hover:text-slate-300",
																	!canSelect && !editing && "cursor-default"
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
					</div>
				</div>

				<div className="flex flex-col items-center gap-2">
					{selected && !editing ? (
						<p className="text-muted-foreground text-xs">
							Selected:{" "}
							<span className="text-foreground font-medium">
								{formatFullDateLabel(
									columns.find(c => c.dateKey === selected.dateKey)?.date ?? focusedDate
								)}{" "}
								· {formatTimeAmPm(selected.time)}
							</span>
						</p>
					) : null}

					{editing ? (
						<p className="text-muted-foreground max-w-sm text-center text-[0.7rem] leading-relaxed">
							Available times are solid pills. Unavailable times show with a strikethrough. Changes
							stay in this browser session only.
						</p>
					) : null}
				</div>
			</CardContent>
		</Card>
	)
}
