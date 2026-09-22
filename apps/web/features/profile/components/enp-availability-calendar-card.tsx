"use client"

import * as React from "react"
import { ArrowLeft01Icon, ArrowRight01Icon, Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { DayButton } from "react-day-picker"

import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/core/components/ui/hover-card"
import { cn } from "@/core/lib/utils"
import { toDateKeyInZone } from "@/core/lib/to-date-key-in-zone"
import {
	selectAppointmentList,
	useAppointmentsQuery,
	useMyEnpAvailabilityQuery,
	useUpdateMyEnpAvailabilityMutation,
} from "@/features/appointments/api/appointments.hooks"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import {
	availabilityDaysFromSchedule,
	ensureAvailabilityDaysInSchedule,
	formatFullDateLabel,
	formatTimeAmPm,
	formatWeekRangeLabel,
	getAvailableSlotsForDate,
	getSampleWeekColumnsForTimeZone,
	isSampleDayFullyUnavailable,
	isSameLocalDay,
	restoreDefaultBusinessDayAvailability,
	setSampleDayFullyUnavailable,
	shiftWeekStart,
	toggleSampleSlotAvailability,
	type EnpWeekSchedule,
} from "@/features/profile/lib/enp-sample-schedule"
import {
	bookingDateKeys,
	bookingForSlot,
	bookingsForDate,
	formatBookingChipTime,
	mergeScheduleBookings,
	type EnpScheduleBooking,
} from "@/features/profile/lib/enp-schedule-bookings"
import { toast } from "sonner"

const DEFAULT_TIME_ZONE = "Asia/Manila"
const MAX_VISIBLE_BOOKING_CHIPS = 3

function BookingChip({
	booking,
	selected,
}: {
	booking: EnpScheduleBooking
	selected?: boolean
}) {
	return (
		<span
			className={cn(
				"flex min-h-7 w-full min-w-0 flex-col justify-center rounded-sm px-1 py-0.5 text-left leading-tight",
				selected
					? "bg-primary-foreground/20 text-primary-foreground"
					: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100"
			)}
		>
			<span className="truncate text-[0.55rem] font-semibold">{booking.clientName}</span>
			<span
				className={cn(
					"truncate text-[0.5rem]",
					selected ? "text-primary-foreground/80" : "text-amber-800/80 dark:text-amber-200/80"
				)}
			>
				{formatBookingChipTime(booking)} · {booking.sessionLabel}
			</span>
		</span>
	)
}

function ScheduleCalendarDayButton({
	day,
	modifiers,
	bookings,
	dayUnavailable,
	className,
	...props
}: React.ComponentProps<typeof DayButton> & {
	bookings: EnpScheduleBooking[]
	dayUnavailable?: boolean
}) {
	const { children: _children, ...buttonProps } = props
	const hasBookings = bookings.length > 0
	const showEllipsis = bookings.length > MAX_VISIBLE_BOOKING_CHIPS
	const visibleBookings = showEllipsis
		? bookings.slice(0, MAX_VISIBLE_BOOKING_CHIPS - 1)
		: bookings.slice(0, MAX_VISIBLE_BOOKING_CHIPS)

	const buttonClassName = cn(
		"group-data-[focused=true]/day:border-ring group-data-[focused=true]/day:ring-ring/50 relative isolate z-10 flex size-auto min-h-[5.5rem] w-full flex-col items-stretch gap-0.5 rounded-(--cell-radius) border-0 p-1 text-left leading-none font-normal outline-none transition-colors",
		"hover:bg-muted/70",
		modifiers.selected
			? "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
			: "bg-transparent text-foreground",
		modifiers.today && !modifiers.selected && "ring-primary ring-2 ring-inset",
		modifiers.outside &&
			!modifiers.selected &&
			"!bg-border/80 text-muted-foreground hover:!bg-border",
		dayUnavailable &&
			!modifiers.selected &&
			"!bg-rose-100/90 text-rose-800 hover:!bg-rose-100 dark:!bg-rose-500/20 dark:text-rose-100",
		className
	)

	const dayContent = (
		<>
			<span
				className={cn(
					"self-start text-[0.7rem] font-semibold tabular-nums",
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
				<span
					className={cn(
						"mt-1 rounded-sm px-1 py-0.5 text-center text-[0.55rem] font-semibold tracking-wide uppercase",
						modifiers.selected
							? "bg-primary-foreground/20 text-primary-foreground"
							: "bg-rose-200/80 text-rose-800 dark:bg-rose-500/30 dark:text-rose-100"
					)}
				>
					Blocked
				</span>
			) : hasBookings ? (
				<div className="mt-0.5 flex min-h-0 w-full flex-col gap-0.5">
					{visibleBookings.map(booking => (
						<BookingChip
							key={booking.id}
							booking={booking}
							selected={Boolean(modifiers.selected)}
						/>
					))}
					{showEllipsis ? (
						<span
							className={cn(
								"flex h-5 w-full items-center justify-center rounded-sm text-[0.65rem] font-semibold",
								modifiers.selected
									? "bg-primary-foreground/20 text-primary-foreground"
									: "bg-muted text-muted-foreground"
							)}
						>
							…
						</span>
					) : null}
				</div>
			) : null}
		</>
	)

	if (!hasBookings || dayUnavailable) {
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
				<p className="text-foreground text-xs font-semibold">{formatFullDateLabel(day.date)}</p>
				<p className="text-muted-foreground mt-0.5 text-[0.7rem]">
					{bookings.length} booking{bookings.length === 1 ? "" : "s"}
				</p>
				<ul className="mt-2.5 flex list-none flex-col gap-2">
					{bookings.map(booking => (
						<li key={booking.id} className="flex items-center gap-2">
							<span className="bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200 flex size-7 shrink-0 items-center justify-center rounded-full text-[0.65rem] font-semibold">
								{booking.initials}
							</span>
							<div className="min-w-0 flex-1">
								<p className="truncate text-xs font-semibold">{booking.clientName}</p>
								<p className="text-muted-foreground text-[0.65rem]">
									{formatBookingChipTime(booking)} · {booking.sessionLabel}
									{booking.source === "pending_review" ? " · pending" : ""}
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
	const [schedule, setSchedule] = React.useState<EnpWeekSchedule>({})
	const [editing, setEditing] = React.useState(false)
	const [bookingTimeZone, setBookingTimeZone] = React.useState(DEFAULT_TIME_ZONE)

	const weekEnd = React.useMemo(() => {
		const end = new Date(weekStart)
		end.setDate(end.getDate() + 6)
		return end
	}, [weekStart])

	const fromDate = React.useMemo(
		() => toDateKeyInZone(weekStart, bookingTimeZone),
		[weekStart, bookingTimeZone]
	)
	const toDate = React.useMemo(
		() => toDateKeyInZone(weekEnd, bookingTimeZone),
		[weekEnd, bookingTimeZone]
	)

	const availabilityQ = useMyEnpAvailabilityQuery({ fromDate, toDate })
	const saveMutation = useUpdateMyEnpAvailabilityMutation()
	const appointmentsQ = useAppointmentsQuery({ page: 1, limit: 100 })
	const reviewsQ = useDocumentReviewRequestsQuery()

	const appointments = selectAppointmentList(appointmentsQ.data)?.items ?? []
	const reviews = reviewsQ.data ?? []

	const bookings = React.useMemo(
		() => mergeScheduleBookings(appointments, reviews, bookingTimeZone),
		[appointments, reviews, bookingTimeZone]
	)

	React.useEffect(() => {
		if (availabilityQ.data?.timeZone) {
			setBookingTimeZone(current =>
				current === availabilityQ.data!.timeZone ? current : availabilityQ.data!.timeZone
			)
		}
	}, [availabilityQ.data?.timeZone])

	React.useEffect(() => {
		if (!availabilityQ.data?.days || editing) return
		setSchedule(current => ensureAvailabilityDaysInSchedule(current, availabilityQ.data.days))
	}, [availabilityQ.data, editing])

	const columns = getSampleWeekColumnsForTimeZone(schedule, weekStart, 7, bookingTimeZone)
	const focusedKey = toDateKeyInZone(focusedDate, bookingTimeZone)
	const focusedDayUnavailable = isSampleDayFullyUnavailable(schedule, focusedKey)
	const focusedBookings = bookingsForDate(bookings, focusedKey)
	const focusedAvailableCount = getAvailableSlotsForDate(schedule, focusedKey).filter(
		slot => !bookingForSlot(bookings, focusedKey, slot.time)
	).length
	const weekAvailableCount = columns.reduce(
		(sum, column) =>
			sum +
			column.slots.filter(
				slot => slot.available && !bookingForSlot(bookings, column.dateKey, slot.time)
			).length,
		0
	)
	const unavailableDates = React.useMemo(() => {
		const keys = new Set([...Object.keys(schedule), ...columns.map(column => column.dateKey)])
		return [...keys]
			.filter(key => isSampleDayFullyUnavailable(schedule, key))
			.map(key => {
				const [yearPart, monthPart, dayPart] = key.split("-")
				return new Date(Number(yearPart), Number(monthPart) - 1, Number(dayPart))
			})
	}, [schedule, columns])
	const bookingDates = React.useMemo(
		() =>
			bookingDateKeys(bookings).map(key => {
				const [yearPart, monthPart, dayPart] = key.split("-")
				return new Date(Number(yearPart), Number(monthPart) - 1, Number(dayPart))
			}),
		[bookings]
	)

	const weekRangeLabel = formatWeekRangeLabel(weekStart, 7)
	const focusedFullLabel = formatFullDateLabel(focusedDate)
	const timeZoneLabel = bookingTimeZone.replace(/_/g, " ")

	function goToWeek(nextStart: Date, focus?: Date) {
		const start = new Date(nextStart.getFullYear(), nextStart.getMonth(), nextStart.getDate())
		const focusDay = focus
			? new Date(focus.getFullYear(), focus.getMonth(), focus.getDate())
			: start
		setWeekStart(start)
		setFocusedDate(focusDay)
		setCalendarMonth(focusDay)
	}

	function handleCalendarSelect(date: Date | undefined) {
		if (!date) return
		goToWeek(date, date)
	}

	function toggleDayUnavailable(dateKey: string) {
		if (!editing) return
		setSchedule(current =>
			isSampleDayFullyUnavailable(current, dateKey)
				? restoreDefaultBusinessDayAvailability(current, dateKey)
				: setSampleDayFullyUnavailable(current, dateKey)
		)
	}

	function handleSlotClick(
		dateKey: string,
		time: string,
		columnDate: Date,
		booked: boolean
	) {
		setFocusedDate(columnDate)
		setCalendarMonth(columnDate)
		if (booked || !editing) return
		setSchedule(current => toggleSampleSlotAvailability(current, dateKey, time))
	}

	async function handleSave() {
		const dateKeys = columns.map(column => column.dateKey)
		const days = availabilityDaysFromSchedule(schedule, dateKeys)
		try {
			await saveMutation.mutateAsync({ days })
			toast.success("Schedule saved — clients will see these times on Find a Notary")
			setEditing(false)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not save schedule")
		}
	}

	function handleCancelEdit() {
		setEditing(false)
		if (availabilityQ.data?.days) {
			setSchedule(ensureAvailabilityDaysInSchedule({}, availabilityQ.data.days))
		}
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
				<CardAction className="flex items-center gap-2">
					{editing ? (
						<>
							<Button
								variant="ghost"
								size="xs"
								type="button"
								disabled={saveMutation.isPending}
								onClick={handleCancelEdit}
							>
								Cancel
							</Button>
							<Button
								variant="default"
								size="xs"
								type="button"
								disabled={saveMutation.isPending || availabilityQ.isLoading}
								onClick={() => void handleSave()}
							>
								{saveMutation.isPending ? "Saving…" : "Save"}
							</Button>
						</>
					) : (
						<Button
							variant="outline"
							size="xs"
							type="button"
							disabled={availabilityQ.isLoading}
							onClick={() => setEditing(true)}
						>
							Edit schedule
						</Button>
					)}
				</CardAction>
			</CardHeader>
			<CardContent className="space-y-5">
				<div className="text-center">
					<p className="text-foreground text-base font-semibold tracking-tight">
						When clients can book you
					</p>
					<p className="text-muted-foreground mt-0.5 text-xs">
						Weekdays 9:00 AM – 5:00 PM · 30-minute slots · {timeZoneLabel}
					</p>
					{editing ? (
						<p className="text-primary mt-1.5 text-xs font-medium">
							Tap a free time to open or block it. Booked slots stay locked.
						</p>
					) : null}
				</div>

				<div className="border-border/70 bg-primary/5 rounded-xl border px-4 py-3 text-center">
					<p className="text-foreground text-lg font-semibold tracking-tight sm:text-xl">
						{focusedFullLabel}
					</p>
					<p className="text-muted-foreground mt-1 text-xs">
						{focusedDayUnavailable
							? "Blocked — no new bookings"
							: `${focusedAvailableCount} open · ${focusedBookings.length} booked`}
						{" · "}
						{weekRangeLabel}
					</p>
					{editing ? (
						<Button
							type="button"
							variant={focusedDayUnavailable ? "outline" : "secondary"}
							size="sm"
							className="mt-3"
							onClick={() => toggleDayUnavailable(focusedKey)}
						>
							{focusedDayUnavailable ? "Open this day" : "Block this day"}
						</Button>
					) : null}
				</div>

				<div className="border-border/70 bg-background w-full rounded-xl border p-2 sm:p-3">
					<Calendar
						mode="single"
						month={calendarMonth}
						onMonthChange={setCalendarMonth}
						selected={focusedDate}
						onSelect={handleCalendarSelect}
						modifiers={{
							inWeek: date => columns.some(column => isSameLocalDay(column.date, date)),
							dayUnavailable: unavailableDates,
							hasBooking: bookingDates,
						}}
						modifiersClassNames={{
							inWeek: "[&_button]:bg-primary/8",
							dayUnavailable: "[&_button]:font-semibold",
						}}
						components={{
							DayButton: ({ day, modifiers, ...props }) => (
								<ScheduleCalendarDayButton
									day={day}
									modifiers={modifiers}
									bookings={bookingsForDate(
										bookings,
										toDateKeyInZone(day.date, bookingTimeZone)
									)}
									dayUnavailable={isSampleDayFullyUnavailable(
										schedule,
										toDateKeyInZone(day.date, bookingTimeZone)
									)}
									{...props}
								/>
							),
						}}
						className="w-full bg-transparent [--cell-size:--spacing(18)]"
						classNames={{
							root: "w-full",
							months: "relative w-full flex flex-col",
							month: "w-full flex flex-col gap-4",
							nav: "absolute inset-x-0 top-0 z-10 flex w-full items-center justify-between",
							button_previous: "size-8 rounded-md",
							button_next: "size-8 rounded-md",
							month_caption: "flex h-8 w-full items-center justify-center px-10",
							caption_label: "text-sm font-medium",
							table: "w-full border-collapse",
							weekdays: "flex w-full",
							weekday:
								"flex-1 text-muted-foreground rounded-(--cell-radius) text-[0.8rem] font-normal select-none",
							week: "mt-2 flex w-full",
							day: "group/day relative h-auto min-h-[5.5rem] w-full flex-1 rounded-(--cell-radius) p-0.5 text-center select-none",
							outside: "bg-border/70 text-muted-foreground",
						}}
					/>
					<p className="text-muted-foreground px-2 pb-1 text-center text-[0.65rem]">
						Amber = real client bookings · Rose = blocked · Highlight = week below
					</p>
				</div>

				<div className="space-y-3">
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
								? "Editing — save when done"
								: availabilityQ.isLoading
									? "Loading…"
									: `${weekAvailableCount} open slots this week`}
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
						<div className="grid min-w-[36rem] grid-cols-7 gap-2 sm:gap-3">
							{columns.map(column => {
								const isFocused = column.dateKey === focusedKey
								const columnUnavailable = isSampleDayFullyUnavailable(
									schedule,
									column.dateKey
								)
								const openCount = column.slots.filter(
									slot =>
										slot.available && !bookingForSlot(bookings, column.dateKey, slot.time)
								).length

								return (
									<div
										key={column.dateKey}
										className={cn(
											"min-w-0 space-y-2 rounded-lg p-1 transition-colors",
											isFocused && "bg-primary/8 ring-primary/25 ring-1",
											columnUnavailable && !isFocused && "bg-rose-50/80 dark:bg-rose-500/10"
										)}
									>
										<button
											type="button"
											onClick={() => {
												setFocusedDate(column.date)
												setCalendarMonth(column.date)
											}}
											className="hover:bg-background/80 w-full rounded-md px-0.5 py-1 text-center transition-colors"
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
											{columnUnavailable ? (
												<p className="text-rose-700 dark:text-rose-300 mt-0.5 text-[0.55rem] font-semibold tracking-wide uppercase">
													Blocked
												</p>
											) : (
												<p className="text-muted-foreground mt-0.5 text-[0.55rem] tabular-nums">
													{openCount} open
												</p>
											)}
										</button>

										{editing ? (
											<Button
												type="button"
												variant="ghost"
												size="xs"
												className="text-muted-foreground hover:text-foreground h-6 w-full px-0 text-[0.6rem]"
												onClick={() => {
													setFocusedDate(column.date)
													toggleDayUnavailable(column.dateKey)
												}}
											>
												{columnUnavailable ? "Open day" : "Block day"}
											</Button>
										) : null}

										<ul className="flex list-none flex-col gap-1">
											{column.slots.map(slot => {
												const booking = bookingForSlot(
													bookings,
													column.dateKey,
													slot.time
												)
												const isBooked = Boolean(booking)

												const slotButton = (
													<button
														type="button"
														disabled={isBooked || !editing}
														onClick={() =>
															handleSlotClick(
																column.dateKey,
																slot.time,
																column.date,
																isBooked
															)
														}
														aria-pressed={isBooked ? true : slot.available}
														aria-label={
															booking
																? `${formatFullDateLabel(column.date)} at ${formatTimeAmPm(slot.time)}, booked with ${booking.clientName}`
																: `${formatFullDateLabel(column.date)} at ${formatTimeAmPm(slot.time)}${
																		slot.available ? ", available" : ", blocked"
																	}`
														}
														className={cn(
															"flex w-full items-center px-1 transition-colors",
															isBooked
																? "min-h-10 flex-col justify-center gap-0 rounded-md bg-amber-100 py-1 text-left text-amber-900 dark:bg-amber-500/20 dark:text-amber-100"
																: "h-7 justify-center rounded-md text-[0.65rem] font-medium tabular-nums sm:text-[0.7rem]",
															!isBooked &&
																slot.available &&
																"bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-100",
															!isBooked &&
																!slot.available &&
																"bg-rose-100/90 text-rose-700/90 dark:bg-rose-500/15 dark:text-rose-300/90",
															editing &&
																!isBooked &&
																slot.available &&
																"hover:bg-emerald-200/90 dark:hover:bg-emerald-500/30",
															editing &&
																!isBooked &&
																!slot.available &&
																"hover:bg-rose-200/80 dark:hover:bg-rose-500/25",
															(isBooked || !editing) && "cursor-default"
														)}
													>
														{booking ? (
															<>
																<span className="w-full truncate text-[0.55rem] font-semibold leading-tight">
																	{booking.clientName}
																</span>
																<span className="w-full truncate text-[0.5rem] leading-tight text-amber-800/80 dark:text-amber-200/80">
																	{formatBookingChipTime(booking)} · {booking.sessionLabel}
																</span>
															</>
														) : (
															formatTimeAmPm(slot.time)
														)}
													</button>
												)

												return (
													<li key={slot.time}>
														{booking ? (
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
																		{booking.clientName}
																	</p>
																	<p className="text-muted-foreground mt-0.5 text-[0.7rem]">
																		{formatBookingChipTime(booking)} · {booking.sessionLabel}
																	</p>
																	<p className="text-muted-foreground mt-1.5 text-[0.65rem]">
																		{booking.source === "pending_review"
																			? "Pending consultation request"
																			: "Confirmed booking"}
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
									</div>
								)
							})}
						</div>
					</div>
				</div>

				<p className="text-muted-foreground mx-auto max-w-md text-center text-[0.7rem] leading-relaxed">
					{editing
						? "Green = open · Rose = blocked · Amber = client booking. Save to update Find a Notary."
						: "Amber chips are real client consultations and appointments. Green times are what clients can still book."}
				</p>
			</CardContent>
		</Card>
	)
}
