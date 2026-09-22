"use client"

import * as React from "react"
import { ArrowLeft01Icon, ArrowRight01Icon, Calendar03Icon, MoreHorizontalCircle01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { DayButton } from "react-day-picker"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/core/components/ui/hover-card"
import { cn } from "@/core/lib/utils"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import {
	ensureSampleDaysInSchedule,
	formatFullDateLabel,
	formatTimeAmPm,
	formatWeekRangeLabel,
	getAvailableSlotsForDate,
	getSampleAppointmentDateKeys,
	getSampleAppointmentForSlot,
	getSampleAppointments,
	getSampleAppointmentsForDate,
	getSampleWeekColumns,
	getSampleWeekSchedule,
	isSampleDayFullyUnavailable,
	isSameLocalDay,
	restoreSampleDayAvailability,
	setSampleDayFullyUnavailable,
	shiftWeekStart,
	toDateKey,
	toggleSampleSlotAvailability,
	type EnpSampleAppointment,
	type EnpSampleWeekSchedule,
} from "@/features/profile/lib/enp-sample-schedule"

const MAX_VISIBLE_APPOINTMENT_CHIPS = 3
/** Visible height for the focused-day time grid before scrolling. */
const FOCUSED_DAY_SLOTS_SCROLL_MAX_HEIGHT = "max-h-56"

function AppointmentChip({
	appointment,
	selected,
}: {
	appointment: EnpSampleAppointment
	selected?: boolean
}) {
	return (
		<span
			className={cn(
				"flex min-h-7 w-full min-w-0 flex-col justify-center rounded-sm px-1 py-0.5 text-left leading-tight",
				selected
					? "bg-primary-foreground/25 text-primary-foreground"
					: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100"
			)}
		>
			<span className="truncate text-[0.55rem] font-semibold">{appointment.clientName}</span>
			<span
				className={cn(
					"truncate text-[0.5rem]",
					selected ? "text-primary-foreground/90" : "text-amber-800/80 dark:text-amber-200/80"
				)}
			>
				{formatTimeAmPm(appointment.time)} · {appointment.sessionType}
			</span>
		</span>
	)
}

function AppointmentEllipsisChip({ selected }: { selected?: boolean }) {
	return (
		<span
			className={cn(
				"flex h-5 w-full min-w-0 items-center justify-center rounded-sm text-[0.65rem] font-semibold leading-none",
				selected
					? "bg-primary-foreground/25 text-primary-foreground"
					: "bg-muted text-muted-foreground"
			)}
			aria-hidden
		>
			…
		</span>
	)
}

function ScheduleCalendarDayButton({
	day,
	modifiers,
	appointments,
	dayUnavailable,
	className,
	...props
}: React.ComponentProps<typeof DayButton> & {
	appointments: EnpSampleAppointment[]
	dayUnavailable?: boolean
}) {
	const { children: _children, ...buttonProps } = props
	const hasAppointments = appointments.length > 0
	const showEllipsis = appointments.length > MAX_VISIBLE_APPOINTMENT_CHIPS
	const visibleAppointments = showEllipsis
		? appointments.slice(0, MAX_VISIBLE_APPOINTMENT_CHIPS - 1)
		: appointments.slice(0, MAX_VISIBLE_APPOINTMENT_CHIPS)

	const buttonClassName = cn(
		"group-data-[focused=true]/day:border-ring group-data-[focused=true]/day:ring-ring/50 relative isolate z-10 flex size-auto w-full flex-col border-0 leading-none font-normal outline-none transition-colors",
		"min-h-9 items-center justify-center gap-0.5 rounded-(--cell-radius) p-0.5 text-center sm:min-h-[6.5rem] sm:items-stretch sm:justify-start sm:gap-0.5 sm:p-1 sm:text-left",
		"hover:bg-muted/70",
		modifiers.selected
			? "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
			: "bg-transparent text-foreground",
		modifiers.today && !modifiers.selected && "ring-primary ring-2 ring-inset",
		modifiers.outside &&
			!modifiers.selected &&
			"!bg-muted/40 text-muted-foreground hover:!bg-muted/60 sm:!bg-border/80 sm:hover:!bg-border",
		dayUnavailable &&
			!modifiers.selected &&
			"!bg-rose-100/90 text-rose-800 hover:!bg-rose-100 dark:!bg-rose-500/20 dark:text-rose-100",
		dayUnavailable && modifiers.selected && "ring-rose-300 ring-2 ring-inset",
		className
	)

	const dayContent = (
		<>
			<span
				className={cn(
					"text-[0.7rem] font-semibold tabular-nums sm:self-start",
					modifiers.selected
						? "text-primary-foreground"
						: dayUnavailable
							? "text-rose-700 dark:text-rose-200"
							: modifiers.outside
								? "text-muted-foreground"
								: "text-foreground"
				)}
			>
				{day.date.getDate()}
			</span>
			{dayUnavailable ? (
				<>
					<span
						className={cn(
							"size-1.5 rounded-full sm:hidden",
							modifiers.selected ? "bg-primary-foreground/80" : "bg-rose-500"
						)}
						aria-hidden
					/>
					<span
						className={cn(
							"mt-1 hidden rounded-sm px-1 py-0.5 text-center text-[0.55rem] font-semibold tracking-wide uppercase sm:block",
							modifiers.selected
								? "bg-primary-foreground/20 text-primary-foreground"
								: "bg-rose-200/80 text-rose-800 dark:bg-rose-500/30 dark:text-rose-100"
						)}
					>
						Unavailable
					</span>
				</>
			) : hasAppointments ? (
				<>
					<span
						className={cn(
							"flex items-center gap-0.5 sm:hidden",
							modifiers.selected ? "text-primary-foreground" : "text-amber-700 dark:text-amber-300"
						)}
						aria-label={`${appointments.length} appointment${appointments.length === 1 ? "" : "s"}`}
					>
						<span
							className={cn(
								"size-1.5 rounded-full",
								modifiers.selected ? "bg-primary-foreground" : "bg-amber-500"
							)}
							aria-hidden
						/>
						{appointments.length > 1 ? (
							<span className="text-[0.55rem] font-semibold tabular-nums leading-none">
								{appointments.length}
							</span>
						) : null}
					</span>
					<div
						className={cn(
							"mt-0.5 hidden min-h-0 w-full flex-col gap-0.5 sm:flex",
							modifiers.outside && !modifiers.selected && "opacity-50"
						)}
					>
						{visibleAppointments.map(appointment => (
							<AppointmentChip
								key={appointment.id}
								appointment={appointment}
								selected={Boolean(modifiers.selected)}
							/>
						))}
						{showEllipsis ? (
							<AppointmentEllipsisChip selected={Boolean(modifiers.selected)} />
						) : null}
					</div>
				</>
			) : null}
		</>
	)

	if (!hasAppointments || dayUnavailable) {
		return (
			<button type="button" {...buttonProps} className={buttonClassName}>
				{dayContent}
			</button>
		)
	}

	return (
		<HoverCard>
			<HoverCardTrigger
				delay={100}
				closeDelay={120}
				render={<button type="button" {...buttonProps} className={buttonClassName} />}
			>
				{dayContent}
			</HoverCardTrigger>
			<HoverCardContent
				side="top"
				align="start"
				sideOffset={6}
				className="w-64 p-3"
				onClick={event => event.stopPropagation()}
			>
				<p className="text-foreground text-xs font-semibold">
					{formatFullDateLabel(day.date)}
				</p>
				<p className="text-muted-foreground mt-0.5 text-[0.7rem]">
					{appointments.length} appointed client{appointments.length === 1 ? "" : "s"}
				</p>
				<ul className="mt-2.5 flex list-none flex-col gap-2">
					{appointments.map(appointment => (
						<li key={appointment.id} className="flex items-center gap-2">
							<span className="bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200 flex size-7 shrink-0 items-center justify-center rounded-full text-[0.65rem] font-semibold">
								{appointment.initials}
							</span>
							<div className="min-w-0 flex-1">
								<p className="truncate text-xs font-semibold">{appointment.clientName}</p>
								<p className="text-muted-foreground text-[0.65rem]">
									{formatTimeAmPm(appointment.time)} · {appointment.sessionType}
								</p>
							</div>
						</li>
					))}
				</ul>
			</HoverCardContent>
		</HoverCard>
	)
}

export function EnpAvailabilityCalendarCard({ className }: { className?: string }) {
	const [weekStart, setWeekStart] = React.useState(() => new Date())
	const [focusedDate, setFocusedDate] = React.useState(() => new Date())
	const [calendarMonth, setCalendarMonth] = React.useState(() => new Date())
	const [schedule, setSchedule] = React.useState<EnpSampleWeekSchedule>(() =>
		getSampleWeekSchedule(new Date())
	)
	const [editing, setEditing] = React.useState(false)
	const [selected, setSelected] = React.useState<{ dateKey: string; time: string } | null>(null)
	const [appointments] = React.useState(() => getSampleAppointments(new Date()))

	const columns = getSampleWeekColumns(schedule, weekStart, 7)
	const focusedKey = toDateKey(focusedDate)
	const focusedDayUnavailable = isSampleDayFullyUnavailable(schedule, focusedKey)
	const focusedAvailableCount = getAvailableSlotsForDate(schedule, focusedKey).filter(
		slot => !getSampleAppointmentForSlot(appointments, focusedKey, slot.time)
	).length
	const appointmentDates = React.useMemo(
		() =>
			getSampleAppointmentDateKeys(appointments).map(key => {
				const [yearPart, monthPart, dayPart] = key.split("-")
				const year = Number(yearPart)
				const month = Number(monthPart)
				const day = Number(dayPart)
				return new Date(year, month - 1, day)
			}),
		[appointments]
	)
	const unavailableDates = React.useMemo(() => {
		const keys = new Set([
			...Object.keys(schedule),
			...columns.map(column => column.dateKey),
		])
		return [...keys]
			.filter(key => isSampleDayFullyUnavailable(schedule, key))
			.map(key => {
				const [yearPart, monthPart, dayPart] = key.split("-")
				return new Date(Number(yearPart), Number(monthPart) - 1, Number(dayPart))
			})
	}, [schedule, columns])
	const weekAvailableCount = columns.reduce(
		(sum, column) =>
			sum +
			column.slots.filter(
				slot =>
					slot.available &&
					!getSampleAppointmentForSlot(appointments, column.dateKey, slot.time)
			).length,
		0
	)
	const weekRangeLabel = formatWeekRangeLabel(weekStart, 7)
	const focusedFullLabel = formatFullDateLabel(focusedDate)

	function appointmentsForDay(date: Date): EnpSampleAppointment[] {
		return getSampleAppointmentsForDate(appointments, toDateKey(date))
	}

	function isDayUnavailable(date: Date): boolean {
		return isSampleDayFullyUnavailable(schedule, toDateKey(date))
	}

	function toggleDayUnavailable(dateKey: string) {
		if (!editing) return
		setSchedule(current =>
			isSampleDayFullyUnavailable(current, dateKey)
				? restoreSampleDayAvailability(current, dateKey)
				: setSampleDayFullyUnavailable(current, dateKey)
		)
		setSelected(null)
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
		setSelected(null)
	}

	function handleCalendarSelect(date: Date | undefined) {
		if (!date) return
		goToWeek(date, date)
	}

	function handleSlotClick(
		dateKey: string,
		time: string,
		available: boolean,
		columnDate: Date,
		booked: boolean
	) {
		setFocusedDate(columnDate)
		setCalendarMonth(columnDate)

		if (booked) return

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
						24/7 notarization · 30-minute slots · local timezone
					</p>
				</div>

				<div className="border-border/70 bg-primary/5 rounded-xl border px-4 py-3 text-center">
					<p className="text-muted-foreground text-[0.7rem] font-medium tracking-wide uppercase">
						Focused day
					</p>
					<p className="text-foreground mt-0.5 text-lg font-semibold tracking-tight sm:text-xl">
						{focusedFullLabel}
					</p>
					<p className="text-muted-foreground mt-1 text-xs">
						{focusedDayUnavailable
							? "Whole day unavailable"
							: `${focusedAvailableCount} open slot${focusedAvailableCount === 1 ? "" : "s"}`}{" "}
						· Week {weekRangeLabel}
					</p>
					{editing ? (
						<Button
							type="button"
							variant={focusedDayUnavailable ? "outline" : "secondary"}
							size="sm"
							className="mt-3"
							onClick={() => toggleDayUnavailable(focusedKey)}
						>
							{focusedDayUnavailable
								? "Restore day availability"
								: "Make whole day unavailable"}
						</Button>
					) : null}
				</div>

				<div className="flex flex-col gap-4">
					<div className="border-border/70 bg-background w-full min-w-0 overflow-hidden rounded-xl border p-2 sm:p-3">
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
								inWeek: date => columns.some(column => isSameLocalDay(column.date, date)),
								hasAppointment: appointmentDates,
								dayUnavailable: unavailableDates,
							}}
							modifiersClassNames={{
								inWeek: "[&_button]:bg-primary/8",
								outside: "opacity-100",
								dayUnavailable: "[&_button]:font-semibold",
							}}
							components={{
								DayButton: ({ day, modifiers, ...props }) => (
									<ScheduleCalendarDayButton
										day={day}
										modifiers={modifiers}
										appointments={appointmentsForDay(day.date)}
										dayUnavailable={isDayUnavailable(day.date)}
										{...props}
									/>
								),
							}}
							className="w-full min-w-0 bg-transparent [--cell-size:--spacing(9)] sm:[--cell-size:--spacing(20)]"
							classNames={{
								root: "w-full min-w-0",
								months: "relative w-full min-w-0 flex flex-col",
								month: "w-full min-w-0 flex flex-col gap-3 sm:gap-4",
								nav: "absolute inset-x-0 top-0 z-10 flex w-full items-center justify-between",
								button_previous: "size-8 rounded-md",
								button_next: "size-8 rounded-md",
								month_caption: "flex h-8 w-full items-center justify-center px-10",
								caption_label: "text-sm font-medium",
								table: "w-full min-w-0 table-fixed border-collapse",
								weekdays: "flex w-full",
								weekday:
									"min-w-0 flex-1 truncate text-muted-foreground rounded-(--cell-radius) text-[0.65rem] font-normal select-none sm:text-[0.8rem]",
								week: "mt-1 flex w-full sm:mt-2",
								day: "group/day relative h-auto min-h-9 min-w-0 w-full flex-1 rounded-(--cell-radius) p-px text-center select-none sm:min-h-[6.5rem] sm:p-0.5",
								outside: "bg-muted/30 text-muted-foreground sm:bg-border/70",
							}}
						/>
						<div className="text-muted-foreground flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-2 pt-1 pb-2 text-center text-[0.65rem] leading-relaxed">
							<span>Select a date to load that day’s times below.</span>
							<span className="hidden sm:inline">
								Hover a date with appointment cells to see appointed clients.
							</span>
							<span className="sm:hidden">Tap a date with a yellow dot to see appointments.</span>
							<span>Red days are fully unavailable.</span>
						</div>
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

						{(() => {
							const focusedColumn = columns.find(column => column.dateKey === focusedKey)
							const focusedSlots = focusedColumn?.slots ?? []

							return (
								<div className="space-y-2">
									<div className="flex items-start justify-between gap-2">
										<p className="text-muted-foreground text-xs">
											{focusedFullLabel} ·{" "}
											{editing
												? "tap a time to toggle availability"
												: "pick a time to continue"}
										</p>
										{editing ? (
											<DropdownMenu>
												<DropdownMenuTrigger
													className={cn(
														buttonVariants({ variant: "ghost", size: "icon-sm" }),
														"text-muted-foreground hover:text-foreground size-7 shrink-0"
													)}
													aria-label={`Day options for ${focusedFullLabel}`}
												>
													<HugeiconsIcon
														icon={MoreHorizontalCircle01Icon}
														strokeWidth={2}
														className="size-3.5"
													/>
												</DropdownMenuTrigger>
												<DropdownMenuContent align="end" className="w-52">
													<DropdownMenuItem
														onClick={() => toggleDayUnavailable(focusedKey)}
													>
														{focusedDayUnavailable
															? "Restore day availability"
															: "Make whole day unavailable"}
													</DropdownMenuItem>
												</DropdownMenuContent>
											</DropdownMenu>
										) : null}
									</div>

									{focusedDayUnavailable ? (
										<p className="text-rose-700 dark:text-rose-300 rounded-lg border border-dashed border-rose-200 px-4 py-6 text-center text-sm dark:border-rose-500/30">
											This day is fully unavailable.
											{editing ? " Use the menu to restore slots." : ""}
										</p>
									) : (
										<ul
											className={cn(
												"grid list-none gap-2 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-3 md:grid-cols-4",
												FOCUSED_DAY_SLOTS_SCROLL_MAX_HEIGHT,
												"[scrollbar-width:thin]"
											)}
											aria-label={`Time slots for ${focusedFullLabel}`}
										>
											{focusedSlots.map(slot => {
												const appointment = getSampleAppointmentForSlot(
													appointments,
													focusedKey,
													slot.time
												)
												const isBooked = Boolean(appointment)
												const isSelected =
													!isBooked &&
													selected?.dateKey === focusedKey &&
													selected.time === slot.time
												const canSelect = !isBooked && (editing || slot.available)

												const slotButton = (
													<button
														type="button"
														disabled={!canSelect && !editing && !isBooked}
														onClick={() =>
															handleSlotClick(
																focusedKey,
																slot.time,
																slot.available,
																focusedDate,
																isBooked
															)
														}
														aria-pressed={
															isBooked ? true : editing ? slot.available : isSelected
														}
														aria-label={
															appointment
																? `${focusedFullLabel} at ${formatTimeAmPm(slot.time)}, booked with ${appointment.clientName}, ${appointment.sessionType}`
																: `${focusedFullLabel} at ${formatTimeAmPm(slot.time)}${
																		slot.available ? ", available" : ", unavailable"
																	}`
														}
														className={cn(
															"flex min-h-10 w-full items-center justify-center rounded-lg border px-3 py-2 text-sm transition-colors",
															"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
															isBooked &&
																"min-h-12 flex-col gap-0 border-amber-200 bg-amber-50 py-1.5 text-left text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-100",
															!isBooked &&
																slot.available &&
																!isSelected &&
																"border-border bg-background text-foreground hover:bg-muted/50",
															!isBooked &&
																!slot.available &&
																"border-rose-200 bg-rose-50/80 text-rose-700/90 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300/90",
															isSelected &&
																"border-emerald-600 bg-emerald-50 text-foreground dark:border-emerald-500 dark:bg-emerald-950/40",
															editing &&
																!isBooked &&
																slot.available &&
																"hover:border-emerald-400 hover:bg-emerald-50/80 dark:hover:bg-emerald-500/10",
															editing &&
																!isBooked &&
																!slot.available &&
																"hover:bg-rose-100 dark:hover:bg-rose-500/20",
															(isBooked || (!canSelect && !editing)) && "cursor-default"
														)}
													>
														{appointment ? (
															<>
																<span className="w-full truncate text-[0.7rem] font-semibold leading-tight">
																	{appointment.clientName}
																</span>
																<span className="w-full truncate text-[0.65rem] leading-tight text-amber-800/80 dark:text-amber-200/80">
																	{formatTimeAmPm(appointment.time)} ·{" "}
																	{appointment.sessionType}
																</span>
															</>
														) : (
															<span className="tabular-nums">
																{formatTimeAmPm(slot.time)}
															</span>
														)}
													</button>
												)

												return (
													<li key={slot.time}>
														{appointment ? (
															<HoverCard>
																<HoverCardTrigger
																	delay={100}
																	closeDelay={120}
																	render={slotButton}
																/>
																<HoverCardContent
																	side="top"
																	align="center"
																	sideOffset={6}
																	className="w-56 p-3"
																	onClick={event => event.stopPropagation()}
																>
																	<p className="text-foreground text-xs font-semibold">
																		{appointment.clientName}
																	</p>
																	<p className="text-muted-foreground mt-0.5 text-[0.7rem]">
																		{formatTimeAmPm(appointment.time)} ·{" "}
																		{appointment.sessionType}
																	</p>
																	<p className="text-muted-foreground mt-1.5 text-[0.65rem]">
																		{focusedFullLabel}
																	</p>
																</HoverCardContent>
															</HoverCard>
														) : (
															slotButton
														)}
													</li>
												)
											})}
										</ul>
									)}
								</div>
							)
						})()}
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
							Outline = available, red = unavailable, yellow = booked. Tap a slot to toggle free or
							busy, or use ··· to mark the whole day unavailable. Changes stay in this browser
							session only.
						</p>
					) : (
						<p className="text-muted-foreground max-w-sm text-center text-[0.7rem] leading-relaxed">
							Pick a date on the calendar, then choose a time. Press Edit schedule to change which
							slots are free.
						</p>
					)}
				</div>
			</CardContent>
		</Card>
	)
}
