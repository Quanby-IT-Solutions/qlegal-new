"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
	ArrowDown01Icon,
	ArrowLeft01Icon,
	ArrowRight01Icon,
	File01Icon,
	UserIcon,
	ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import {
	addDays,
	addMonths,
	format,
	isSameDay,
	isSameMonth,
	isToday,
	startOfMonth,
	startOfWeek,
	subMonths,
} from "date-fns"

import type { Appointment, UserProfile } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"
import { surfaceBar, surfaceMark, surfaceSolid } from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"
import { useAllAppointmentsQuery } from "@/features/appointments/api/appointments.hooks"
import { appointmentCompletedDisplayLabel } from "@/features/appointments/lib/completed-status"
import {
	buildEnpCalendarEntries,
	enpAppointmentsCalendarDetailsHref,
	groupEnpCalendarByDay,
	keepOnEnpAppointmentsCalendar,
	type EnpCalendarEntry,
	type EnpCalendarSource,
} from "@/features/appointments/lib/enp-shared-calendar"
import { canAccessMeetingLobby } from "@/features/appointments/lib/meeting-access"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	commissionBlocksSessionStart,
	isEnpCommissionBlocked,
} from "@/features/dashboard/lib/enp-commission-gate"
import { useScopedDocumentReviewRequests } from "@/features/document-review/api/scoped-document-review-requests"
import {
	monthGridDays,
	transactionCounterpart,
	transactionDayKey,
	uploadIdsByAppointment,
} from "@/features/notary-directory/lib/transaction-calendar"
import {
	isConsultationOnlyAccount,
	isConsultationOnlyPurpose,
} from "@/features/profile/lib/account-role-badge"

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const CELL_CHIP_LIMIT = 2

const SOURCES: { key: EnpCalendarSource; label: string; hint: string }[] = [
	{
		key: "scheduled",
		label: "Your appointments",
		hint: "Sessions you are scheduled to conduct",
	},
	{
		key: "uploaded",
		label: "Your uploads",
		hint: "Documents you sent for another ENP to notarize",
	},
]

const SOURCE_STYLES: Record<
	EnpCalendarSource,
	{ dot: string; chip: string; pill: string; rail: string }
> = {
	scheduled: {
		dot: surfaceSolid.teal,
		chip: surfaceSolid.teal,
		pill: surfaceMark.teal,
		rail: surfaceBar.teal,
	},
	uploaded: {
		dot: surfaceSolid.navy,
		chip: surfaceSolid.navy,
		pill: surfaceMark.navy,
		rail: surfaceBar.navy,
	},
}

function plural(count: number, word: string): string {
	return `${count} ${word}${count === 1 ? "" : "s"}`
}

function isClosed(status: Appointment["status"]): boolean {
	return status === "cancelled" || status === "declined"
}

export function EnpSharedCalendar({
	onViewDetails,
	initialSelectedDate,
	filterAppointment,
	filterDate,
	strip,
}: {
	/**
	 * Mobile Transactions list: render as a collapsed week strip (with the legend and Today)
	 * that expands to the month grid. No day panel — the list below shows the day.
	 */
	strip?: { onSelectDay?: (day: Date) => void }
	/** When set, the parent opens the booking. Otherwise this calendar opens the appointment or upload page. */
	onViewDetails?: (appointment: Appointment) => void
	filterAppointment?: (appointment: Appointment) => boolean
	filterDate?: Date | null
	initialSelectedDate?: Date
}) {
	const router = useRouter()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const viewerId = profile?.id
	const consultationsOnly = isConsultationOnlyAccount(profile)
	const commissionBlocked = isEnpCommissionBlocked(profile) && !consultationsOnly

	// Include consultation quote shells (real scheduled holds). Notarization checkout shells
	// stay out via keepOnEnpAppointmentsCalendar below.
	const scheduledQ = useAllAppointmentsQuery({
		excludeInPersonQuicksign: true,
		includeDocumentReviewQuoteStaging: true,
	})
	const uploadedQ = useAllAppointmentsQuery({
		asPrincipal: true,
		includeDocumentReviewQuoteStaging: true,
	})
	const { requests: uploads } = useScopedDocumentReviewRequests({ bothSides: true })
	const uploadIdByAppointment = React.useMemo(() => uploadIdsByAppointment(uploads), [uploads])
	const notarizationCompleteByAppointment = React.useMemo(() => {
		const map = new Map<string, boolean>()
		for (const upload of uploads) {
			const linkedId = upload.approvedAppointmentId?.trim()
			if (linkedId && upload.notarizationComplete === true && !map.has(linkedId)) {
				map.set(linkedId, true)
			}
		}
		return map
	}, [uploads])
	const loading = profileQ.isLoading || scheduledQ.isLoadingAll || uploadedQ.isLoadingAll

	const entries = React.useMemo(() => {
		const scheduled = scheduledQ.items.filter(keepOnEnpAppointmentsCalendar)
		const uploaded = uploadedQ.items.filter(keepOnEnpAppointmentsCalendar)
		const scheduledItems = consultationsOnly
			? scheduled.filter(item => isConsultationOnlyPurpose(item.appointmentPurpose))
			: scheduled
		return buildEnpCalendarEntries(scheduledItems, uploaded, viewerId).filter(
			entry => !filterAppointment || filterAppointment(entry.appointment)
		)
	}, [consultationsOnly, scheduledQ.items, uploadedQ.items, viewerId, filterAppointment])

	const [visibleSources, setVisibleSources] = React.useState<Set<EnpCalendarSource>>(
		() => new Set<EnpCalendarSource>(["scheduled", "uploaded"])
	)
	const [month, setMonth] = React.useState(() => startOfMonth(initialSelectedDate ?? new Date()))
	const [selected, setSelected] = React.useState(() => initialSelectedDate ?? new Date())

	React.useEffect(() => {
		if (filterDate) {
			setSelected(filterDate)
			setMonth(startOfMonth(filterDate))
		}
	}, [filterDate])

	const [stripExpanded, setStripExpanded] = React.useState(false)
	const [weekAnchor, setWeekAnchor] = React.useState(() => initialSelectedDate ?? new Date())
	const stripGridId = React.useId()
	React.useEffect(() => {
		if (filterDate) setWeekAnchor(filterDate)
	}, [filterDate])

	const byDay = React.useMemo(() => groupEnpCalendarByDay(entries), [entries])
	const visibleByDay = React.useMemo(() => {
		const next = new Map<string, EnpCalendarEntry[]>()
		for (const [key, list] of byDay) {
			const shown = list.filter(entry => visibleSources.has(entry.source))
			if (shown.length > 0) next.set(key, shown)
		}
		return next
	}, [byDay, visibleSources])

	const sourceCounts = React.useMemo(() => {
		const counts: Record<EnpCalendarSource, number> = { scheduled: 0, uploaded: 0 }
		for (const list of byDay.values()) {
			for (const entry of list) {
				if (isSameMonth(entry.start, month)) counts[entry.source] += 1
			}
		}
		return counts
	}, [byDay, month])

	const days = React.useMemo(() => monthGridDays(month), [month])
	const selectedEntries = visibleByDay.get(transactionDayKey(selected)) ?? []

	function toggleSource(source: EnpCalendarSource) {
		setVisibleSources(current => {
			const next = new Set(current)
			if (next.has(source) && next.size > 1) next.delete(source)
			else next.add(source)
			return next
		})
	}

	function selectDay(day: Date) {
		setSelected(day)
		if (!isSameMonth(day, month)) setMonth(startOfMonth(day))
	}

	function goToToday() {
		const today = new Date()
		setSelected(today)
		setMonth(startOfMonth(today))
	}

	function joinSession(appointmentId: string) {
		router.push(`/appointments/${appointmentId}/lobby` as Route)
	}

	if (strip) {
		const weekStart = startOfWeek(weekAnchor)
		const stripDays = stripExpanded
			? days
			: Array.from({ length: 7 }, (_, offset) => addDays(weekStart, offset))
		const heading = format(stripExpanded ? month : weekAnchor, "MMMM yyyy")

		const pickDay = (day: Date) => {
			setSelected(day)
			setWeekAnchor(day)
			if (!isSameMonth(day, month)) setMonth(startOfMonth(day))
			strip.onSelectDay?.(day)
		}
		const step = (direction: 1 | -1) => {
			if (stripExpanded) {
				setMonth(current => addMonths(current, direction))
				return
			}
			const next = addDays(weekAnchor, direction * 7)
			setWeekAnchor(next)
			setMonth(startOfMonth(next))
		}
		const toggleExpanded = () => {
			if (stripExpanded) {
				setWeekAnchor(isSameMonth(selected, month) ? selected : month)
			} else {
				setMonth(startOfMonth(weekAnchor))
			}
			setStripExpanded(current => !current)
		}

		return (
			<section
				aria-label="Transactions calendar"
				className="border-border bg-card space-y-3 rounded-2xl border p-3"
			>
				<header className="flex items-center gap-1">
					<h2 className="text-base font-semibold tracking-tight" aria-live="polite">
						{heading}
					</h2>
					<div className="flex items-center">
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label={stripExpanded ? "Previous month" : "Previous week"}
							onClick={() => step(-1)}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
						</Button>
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label={stripExpanded ? "Next month" : "Next week"}
							onClick={() => step(1)}
						>
							<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
						</Button>
					</div>
					<Button
						variant="ghost"
						size="sm"
						className="text-primary ml-auto gap-1 px-2 font-semibold"
						aria-expanded={stripExpanded}
						aria-controls={stripGridId}
						onClick={toggleExpanded}
					>
						{stripExpanded ? "Collapse calendar" : "Expand calendar"}
						<HugeiconsIcon
							icon={ArrowDown01Icon}
							className={cn("size-4 transition-transform", stripExpanded && "rotate-180")}
							aria-hidden
						/>
					</Button>
				</header>

				<div className="flex items-center gap-2">
					<div
						role="group"
						aria-label="Show on calendar"
						className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5"
					>
						{SOURCES.map(source => {
							const on = visibleSources.has(source.key)
							return (
								<button
									key={source.key}
									type="button"
									aria-pressed={on}
									title={source.hint}
									onClick={() => toggleSource(source.key)}
									className={cn(
										"focus-visible:ring-ring/50 inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px]",
										on
											? "border-border bg-background text-foreground"
											: "text-muted-foreground border-dashed opacity-60 hover:opacity-100"
									)}
								>
									<span
										className={cn("size-2 rounded-full", SOURCE_STYLES[source.key].dot)}
										aria-hidden
									/>
									{source.label}
									<span className="text-muted-foreground tabular-nums">
										{sourceCounts[source.key]}
									</span>
								</button>
							)
						})}
					</div>
					<Button
						variant="outline"
						size="sm"
						className="shrink-0"
						onClick={() => {
							goToToday()
							const today = new Date()
							setWeekAnchor(today)
							strip.onSelectDay?.(today)
						}}
					>
						Today
					</Button>
				</div>

				<div className="text-muted-foreground grid grid-cols-7 text-center text-xs font-medium">
					{WEEKDAYS.map(day => (
						<div key={day}>{day}</div>
					))}
				</div>
				<div id={stripGridId} role="grid" aria-label={heading} className="grid grid-cols-7 gap-y-1">
					{stripDays.map((day, index) => {
						const key = transactionDayKey(day)
						const list = visibleByDay.get(key) ?? []
						const isSelected = isSameDay(day, selected)
						const muted = stripExpanded && !isSameMonth(day, month)
						return (
							<button
								key={`${key}-${index}`}
								type="button"
								role="gridcell"
								aria-selected={isSelected}
								aria-label={`${format(day, "EEEE, MMMM d")}${list.length ? `, ${plural(list.length, "booking")}` : ""}`}
								onClick={() => pickDay(day)}
								className={cn(
									"focus-visible:ring-ring/50 flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl py-1 outline-none focus-visible:ring-[3px]",
									isSelected ? "bg-primary/10" : "hover:bg-muted/60"
								)}
							>
								<span
									className={cn(
										"flex size-8 items-center justify-center rounded-full text-sm tabular-nums",
										isToday(day)
											? "bg-primary text-primary-foreground font-semibold"
											: isSelected
												? "text-primary font-semibold"
												: muted
													? "text-muted-foreground/60"
													: "text-foreground"
									)}
								>
									{format(day, "d")}
								</span>
								<span className="flex h-1.5 gap-0.5" aria-hidden>
									{loading
										? null
										: [...new Set(list.map(entry => entry.source))].map(source => (
												<span
													key={source}
													className={cn("size-1.5 rounded-full", SOURCE_STYLES[source].dot)}
												/>
											))}
								</span>
							</button>
						)
					})}
				</div>
			</section>
		)
	}

	return (
		<div className="space-y-3">
			<div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
				<section className="border-border bg-card overflow-hidden rounded-2xl border">
					<header className="flex flex-wrap items-center gap-2 border-b p-3 sm:p-4">
						<Button variant="outline" size="sm" onClick={goToToday}>
							Today
						</Button>
						<div className="flex items-center">
							<Button
								variant="ghost"
								size="icon-sm"
								aria-label="Previous month"
								onClick={() => setMonth(current => subMonths(current, 1))}
							>
								<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
							</Button>
							<Button
								variant="ghost"
								size="icon-sm"
								aria-label="Next month"
								onClick={() => setMonth(current => addMonths(current, 1))}
							>
								<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
							</Button>
						</div>
						<h2 className="text-lg font-semibold tracking-tight sm:text-xl" aria-live="polite">
							{format(month, "MMMM yyyy")}
						</h2>
						<div
							role="group"
							aria-label="Show on calendar"
							className="ml-auto flex flex-wrap items-center gap-1.5"
						>
							{SOURCES.map(source => {
								const on = visibleSources.has(source.key)
								return (
									<button
										key={source.key}
										type="button"
										aria-pressed={on}
										title={source.hint}
										onClick={() => toggleSource(source.key)}
										className={cn(
											"focus-visible:ring-ring/50 inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px]",
											on
												? "border-border bg-background text-foreground"
												: "text-muted-foreground border-dashed opacity-60 hover:opacity-100"
										)}
									>
										<span
											className={cn("size-2 rounded-full", SOURCE_STYLES[source.key].dot)}
											aria-hidden
										/>
										{source.label}
										<span className="text-muted-foreground tabular-nums">
											{sourceCounts[source.key]}
										</span>
									</button>
								)
							})}
						</div>
					</header>

					<div className="text-muted-foreground grid grid-cols-7 border-b text-center text-xs font-medium">
						{WEEKDAYS.map(day => (
							<div key={day} className="py-2">
								{day}
							</div>
						))}
					</div>

					<div role="grid" aria-label={format(month, "MMMM yyyy")} className="grid grid-cols-7">
						{days.map((day, index) => {
							const key = transactionDayKey(day)
							const list = visibleByDay.get(key) ?? []
							const inMonth = isSameMonth(day, month)
							const isSelected = isSameDay(day, selected)
							const extra = list.length - CELL_CHIP_LIMIT

							return (
								<button
									key={`${key}-${index}`}
									type="button"
									role="gridcell"
									aria-selected={isSelected}
									aria-label={`${format(day, "EEEE, MMMM d")}${list.length ? `, ${plural(list.length, "booking")}` : ""}`}
									onClick={() => selectDay(day)}
									className={cn(
										"focus-visible:ring-ring/50 relative flex min-h-16 flex-col items-stretch gap-1 border-b p-1 text-left align-top transition-colors outline-none focus-visible:z-10 focus-visible:ring-[3px] sm:min-h-28 sm:p-1.5",
										index % 7 !== 6 && "border-r",
										inMonth ? "bg-card" : "bg-muted/30",
										isSelected
											? "bg-primary/5 ring-primary z-[1] ring-2 ring-inset"
											: "hover:bg-muted/50"
									)}
								>
									<span
										className={cn(
											"flex size-7 items-center justify-center self-start rounded-full text-sm tabular-nums",
											isToday(day)
												? "bg-primary text-primary-foreground font-semibold"
												: inMonth
													? "text-foreground"
													: "text-muted-foreground/60"
										)}
									>
										{format(day, "d")}
									</span>

									{loading ? null : (
										<>
											<span className="flex flex-wrap gap-0.5 px-1 sm:hidden" aria-hidden>
												{[...new Set(list.map(entry => entry.source))].map(source => (
													<span
														key={source}
														className={cn("size-1.5 rounded-full", SOURCE_STYLES[source].dot)}
													/>
												))}
											</span>
											<span className="hidden flex-col gap-1 sm:flex" aria-hidden>
												{list.slice(0, CELL_CHIP_LIMIT).map(entry => (
													<span
														key={entry.appointment.id}
														className={cn(
															"block truncate rounded-md px-1.5 py-1 text-[0.6875rem] leading-tight",
															SOURCE_STYLES[entry.source].chip,
															isClosed(entry.appointment.status) && "opacity-70"
														)}
													>
														<span className="block truncate font-semibold">
															{format(entry.start, "h:mm a")}
														</span>
														<span
															className={cn(
																"block truncate",
																isClosed(entry.appointment.status) && "line-through"
															)}
														>
															{entry.appointment.title}
														</span>
													</span>
												))}
												{extra > 0 ? (
													<span className="text-muted-foreground px-1.5 text-[0.6875rem] font-medium">
														+{extra} more
													</span>
												) : null}
											</span>
										</>
									)}
								</button>
							)
						})}
					</div>
				</section>

				<EnpCalendarDayPanel
					day={selected}
					entries={selectedEntries}
					loading={loading}
					viewerId={viewerId}
					commissionBlocked={commissionBlocked}
					uploadIdByAppointment={uploadIdByAppointment}
					notarizationCompleteByAppointment={notarizationCompleteByAppointment}
					onDayChange={selectDay}
					onViewDetails={onViewDetails}
					onJoin={joinSession}
				/>
			</div>

			<ul className="text-muted-foreground flex flex-wrap gap-x-5 gap-y-2 text-sm">
				{SOURCES.map(source => (
					<li key={source.key} className="flex items-center gap-2">
						<span
							className={cn("size-2.5 rounded-full", SOURCE_STYLES[source.key].dot)}
							aria-hidden
						/>
						<span>
							<span className="text-foreground font-medium">{source.label}.</span> {source.hint}
						</span>
					</li>
				))}
			</ul>
		</div>
	)
}

function EnpCalendarDayPanel({
	day,
	entries,
	loading,
	viewerId,
	commissionBlocked,
	uploadIdByAppointment,
	notarizationCompleteByAppointment,
	onDayChange,
	onViewDetails,
	onJoin,
}: {
	day: Date
	entries: EnpCalendarEntry[]
	loading: boolean
	viewerId: string | undefined
	commissionBlocked: boolean
	uploadIdByAppointment: ReadonlyMap<string, string>
	notarizationCompleteByAppointment: ReadonlyMap<string, boolean>
	onDayChange: (day: Date) => void
	onViewDetails?: (appointment: Appointment) => void
	onJoin: (appointmentId: string) => void
}) {
	return (
		<aside
			aria-label="Bookings on the selected day"
			className="border-border bg-card flex min-h-0 flex-col rounded-2xl border lg:sticky lg:top-20 lg:self-start"
		>
			<header className="flex items-start justify-between gap-2 border-b p-4">
				<div>
					<h3 className="text-lg font-semibold tracking-tight">
						{format(day, "EEE, MMMM d, yyyy")}
					</h3>
					<p className="text-muted-foreground text-sm">
						{loading ? "Loading…" : plural(entries.length, "booking")}
					</p>
				</div>
				<div className="flex">
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label="Previous day"
						onClick={() => onDayChange(addDays(day, -1))}
					>
						<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
					</Button>
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label="Next day"
						onClick={() => onDayChange(addDays(day, 1))}
					>
						<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
					</Button>
				</div>
			</header>

			<div className="max-h-[min(45rem,calc(100vh-12rem))] min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 [scrollbar-width:thin]">
				{loading ? (
					[0, 1].map(i => <Skeleton key={i} className="h-36 w-full rounded-xl" />)
				) : entries.length === 0 ? (
					<p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">
						Nothing scheduled on this day.
					</p>
				) : (
					entries.map(entry => (
						<EnpCalendarDayCard
							key={entry.appointment.id}
							entry={entry}
							viewerId={viewerId}
							commissionBlocked={commissionBlocked}
							uploadIdByAppointment={uploadIdByAppointment}
							notarizationCompleteByAppointment={notarizationCompleteByAppointment}
							onViewDetails={onViewDetails}
							onJoin={onJoin}
						/>
					))
				)}
			</div>
		</aside>
	)
}

function EnpCalendarDayCard({
	entry,
	viewerId,
	commissionBlocked,
	uploadIdByAppointment,
	notarizationCompleteByAppointment,
	onViewDetails,
	onJoin,
}: {
	entry: EnpCalendarEntry
	viewerId: string | undefined
	commissionBlocked: boolean
	uploadIdByAppointment: ReadonlyMap<string, string>
	notarizationCompleteByAppointment: ReadonlyMap<string, boolean>
	onViewDetails?: (appointment: Appointment) => void
	onJoin: (appointmentId: string) => void
}) {
	const { appointment, source, start, end } = entry
	const style = SOURCE_STYLES[source]
	const closed = isClosed(appointment.status)
	const counterpart = transactionCounterpart(appointment, viewerId)
	const sourceLabel = source === "scheduled" ? "Your appointment" : "Your upload"
	const statusLabel = appointmentCompletedDisplayLabel(appointment, {
		notarizationComplete: notarizationCompleteByAppointment.get(appointment.id) ?? null,
	})
	const detailsHref = enpAppointmentsCalendarDetailsHref(appointment, source, uploadIdByAppointment)
	const canJoin =
		source === "scheduled" &&
		!commissionBlocksSessionStart(commissionBlocked, appointment.appointmentPurpose) &&
		canAccessMeetingLobby(appointment, { viewerUserId: viewerId })

	return (
		<article
			className={cn(
				"border-border relative space-y-2.5 overflow-hidden rounded-xl border p-3.5 pl-5 before:absolute before:inset-y-0 before:left-0 before:w-1",
				style.rail
			)}
		>
			<div className="flex flex-wrap items-center gap-2 text-sm">
				<span
					className={cn(
						"inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold",
						style.pill
					)}
				>
					<span className={cn("size-1.5 rounded-full", style.dot)} aria-hidden />
					{sourceLabel}
				</span>
				<span className="text-muted-foreground text-xs font-medium">{statusLabel}</span>
				<span className="text-muted-foreground tabular-nums">
					{format(start, "h:mm a")} – {format(end, "h:mm a")}
				</span>
			</div>
			<h4 className={cn("leading-snug font-semibold", closed && "line-through opacity-70")}>
				{appointment.title}
			</h4>
			<dl className="text-muted-foreground space-y-1 text-sm">
				<div className="flex items-center gap-2">
					<dt className="sr-only">{counterpart.role}</dt>
					<HugeiconsIcon icon={UserIcon} className="size-4 shrink-0" aria-hidden />
					<dd className="truncate">
						{counterpart.role}: {counterpart.name}
					</dd>
				</div>
				<div className="flex items-center gap-2">
					<dt className="sr-only">Service</dt>
					<HugeiconsIcon icon={File01Icon} className="size-4 shrink-0" aria-hidden />
					<dd>
						{isConsultationOnlyPurpose(appointment.appointmentPurpose)
							? "Consultation"
							: "Notarization"}
					</dd>
				</div>
			</dl>
			<div className="flex flex-col gap-2">
				{onViewDetails ? (
					<Button
						variant="outline"
						size="sm"
						className="w-full gap-2"
						onClick={() => onViewDetails(appointment)}
					>
						<HugeiconsIcon icon={ViewIcon} className="size-4" aria-hidden />
						View details
					</Button>
				) : (
					<Link
						href={detailsHref as Route}
						className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full gap-2")}
					>
						<HugeiconsIcon icon={ViewIcon} className="size-4" aria-hidden />
						View details
					</Link>
				)}
				{canJoin ? (
					<Button size="sm" className="w-full" onClick={() => onJoin(appointment.id)}>
						Open session
					</Button>
				) : null}
			</div>
		</article>
	)
}
