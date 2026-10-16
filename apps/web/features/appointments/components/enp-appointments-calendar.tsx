"use client"

import * as React from "react"
import { Calendar03FreeIcons, SearchIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format, isSameMonth, parseISO, startOfDay } from "date-fns"

import type { Appointment } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { cn } from "@/core/lib/utils"

import { toRowAppointment, type AppointmentRowModel } from "../lib/appointment-row-model"
import { sortAppointmentsEarliestFirst } from "../lib/appointment-sorting"
import type { EnpAppointmentsLayout } from "../lib/enp-appointments-layout"
import { NOTARIZATION_TYPE_LABELS, sessionModeDisplayLabel, STATUS_LABELS } from "../lib/labels"
import { AppointmentRow } from "./appointment-row"
import { AppointmentsListPagination } from "./appointments-list-pagination"
import { ClientAppointmentsLayoutToggle } from "./client-appointments-layout-toggle"

const DAY_PAGE_SIZE = 5

function dayKey(date: Date): string {
	return format(startOfDay(date), "yyyy-MM-dd")
}

function appointmentDay(appointment: Appointment): Date | null {
	try {
		return startOfDay(parseISO(appointment.scheduledAt))
	} catch {
		return null
	}
}

function pickInitialSelectedDay(
	appointmentsByDay: Map<string, Appointment[]>,
	preferred: Date
): Date {
	if (appointmentsByDay.has(dayKey(preferred))) return preferred

	const sortedDays = [...appointmentsByDay.keys()]
		.map(key => {
			const [year, monthNum, day] = key.split("-").map(Number)
			return new Date(year!, monthNum! - 1, day!)
		})
		.sort((a, b) => a.getTime() - b.getTime())

	const today = startOfDay(new Date())
	const upcoming = sortedDays.find(day => day.getTime() >= today.getTime())
	return upcoming ?? sortedDays[0] ?? preferred
}

function appointmentMatchesQuery(appointment: Appointment, query: string): boolean {
	const q = query.trim().toLowerCase()
	if (!q) return true

	const purpose =
		(appointment.appointmentPurpose ?? "notarization") === "consultation"
			? "consultation"
			: "notarization"

	const haystack = [
		appointment.clientName,
		appointment.title,
		appointment.description ?? "",
		purpose,
		NOTARIZATION_TYPE_LABELS[appointment.notarizationType],
		sessionModeDisplayLabel(appointment, "enp"),
		STATUS_LABELS[appointment.status],
		format(parseISO(appointment.scheduledAt), "h:mm a"),
		format(parseISO(appointment.scheduledAt), "MMM d, yyyy"),
	]
		.join(" ")
		.toLowerCase()

	return haystack.includes(q)
}

function isConsultationAppointment(appointment: Appointment): boolean {
	return (appointment.appointmentPurpose ?? "notarization") === "consultation"
}

function datesFromDayKeys(keys: Iterable<string>): Date[] {
	return [...keys].map(key => {
		const [year, monthNum, day] = key.split("-").map(Number)
		return new Date(year!, monthNum! - 1, day!)
	})
}

function formatCount(count: number, singular: string, plural = `${singular}s`): string {
	return `${count} ${count === 1 ? singular : plural}`
}

export function EnpAppointmentsCalendar({
	appointments,
	initialSelectedDate,
	layout,
	onLayoutChange,
	onConfirm,
	onSendQuote,
	onCancel,
	onJoinLobby,
	onReschedule,
	kycVerified,
	commissionBlocked,
}: {
	appointments: Appointment[]
	initialSelectedDate?: Date
	layout: EnpAppointmentsLayout
	onLayoutChange: (layout: EnpAppointmentsLayout) => void
	onConfirm: (id: string) => void
	onSendQuote: (appointment: AppointmentRowModel) => void
	onCancel: (id: string) => void
	onJoinLobby: (id: string) => void
	onReschedule: (appointment: AppointmentRowModel) => void
	kycVerified: boolean
	commissionBlocked: boolean
}) {
	const appointmentsByDay = React.useMemo(() => {
		const map = new Map<string, Appointment[]>()
		for (const appointment of appointments) {
			const day = appointmentDay(appointment)
			if (!day) continue
			const key = dayKey(day)
			const existing = map.get(key)
			if (existing) {
				existing.push(appointment)
			} else {
				map.set(key, [appointment])
			}
		}
		for (const list of map.values()) {
			const sorted = sortAppointmentsEarliestFirst(list)
			list.splice(0, list.length, ...sorted)
		}
		return map
	}, [appointments])

	const [selected, setSelected] = React.useState<Date | undefined>(() =>
		pickInitialSelectedDay(appointmentsByDay, initialSelectedDate ?? new Date())
	)
	const [month, setMonth] = React.useState<Date>(() => selected ?? new Date())
	const [search, setSearch] = React.useState("")
	const [page, setPage] = React.useState(1)
	const [calendarDialogOpen, setCalendarDialogOpen] = React.useState(false)
	const deferredSearch = React.useDeferredValue(search)

	React.useEffect(() => {
		if (appointmentsByDay.size === 0) return
		if (initialSelectedDate) {
			setSelected(initialSelectedDate)
			setMonth(initialSelectedDate)
			setPage(1)
			return
		}
		setSelected(prev => {
			if (prev && appointmentsByDay.has(dayKey(prev))) return prev
			return pickInitialSelectedDay(appointmentsByDay, new Date())
		})
	}, [appointmentsByDay, initialSelectedDate])

	React.useEffect(() => {
		if (!selected) return
		setMonth(prev => (isSameMonth(prev, selected) ? prev : selected))
	}, [selected])

	const sessionDayMarkers = React.useMemo(() => {
		const notarizationOnly = new Set<string>()
		const consultationOnly = new Set<string>()
		const mixed = new Set<string>()

		for (const [key, list] of appointmentsByDay) {
			let hasConsultation = false
			let hasNotarization = false
			for (const appointment of list) {
				if (isConsultationAppointment(appointment)) hasConsultation = true
				else hasNotarization = true
				if (hasConsultation && hasNotarization) break
			}
			if (hasConsultation && hasNotarization) mixed.add(key)
			else if (hasConsultation) consultationOnly.add(key)
			else notarizationOnly.add(key)
		}

		return {
			notarizationOnly: datesFromDayKeys(notarizationOnly),
			consultationOnly: datesFromDayKeys(consultationOnly),
			mixed: datesFromDayKeys(mixed),
		}
	}, [appointmentsByDay])

	const busyDays = React.useMemo(
		() => datesFromDayKeys(appointmentsByDay.keys()),
		[appointmentsByDay]
	)

	const selectedDayAppointments = React.useMemo(() => {
		if (!selected) return []
		return appointmentsByDay.get(dayKey(selected)) ?? []
	}, [appointmentsByDay, selected])

	const consultationCount = selectedDayAppointments.filter(isConsultationAppointment).length
	const notarizationCount = selectedDayAppointments.length - consultationCount

	const filteredAppointments = React.useMemo(
		() =>
			selectedDayAppointments.filter(appointment =>
				appointmentMatchesQuery(appointment, deferredSearch)
			),
		[deferredSearch, selectedDayAppointments]
	)

	const totalPages = Math.max(1, Math.ceil(filteredAppointments.length / DAY_PAGE_SIZE))
	const safePage = Math.min(page, totalPages)
	const pagedAppointments = React.useMemo(() => {
		const start = (safePage - 1) * DAY_PAGE_SIZE
		return filteredAppointments.slice(start, start + DAY_PAGE_SIZE)
	}, [filteredAppointments, safePage])

	React.useEffect(() => {
		setPage(1)
		setSearch("")
	}, [selected])

	React.useEffect(() => {
		setPage(1)
	}, [deferredSearch])

	React.useEffect(() => {
		if (page !== safePage) setPage(safePage)
	}, [page, safePage])

	const monthSessionCount = React.useMemo(
		() =>
			busyDays
				.filter(day => isSameMonth(day, month))
				.reduce((total, day) => {
					return total + (appointmentsByDay.get(dayKey(day))?.length ?? 0)
				}, 0),
		[appointmentsByDay, busyDays, month]
	)

	const monthDayCount = React.useMemo(
		() => busyDays.filter(day => isSameMonth(day, month)).length,
		[busyDays, month]
	)

	const selectedHeading = selected ? format(selected, "EEEE, MMM d") : "Select a day"
	const selectedYear = selected ? format(selected, "yyyy") : null

	const remoteCount = selectedDayAppointments.filter(a => a.sessionMode === "remote").length
	const inPersonCount = selectedDayAppointments.filter(a => a.sessionMode === "in_person").length
	const hybridCount = selectedDayAppointments.filter(a => a.sessionMode === "hybrid").length
	const hasDaySessions = selectedDayAppointments.length > 0
	const hasSearchResults = filteredAppointments.length > 0

	const daySummaryParts = React.useMemo(() => {
		if (!hasDaySessions) return []
		const parts = [formatCount(selectedDayAppointments.length, "session")]
		if (consultationCount > 0) parts.push(formatCount(consultationCount, "consultation"))
		if (notarizationCount > 0 && consultationCount > 0) {
			parts.push(formatCount(notarizationCount, "notarization"))
		}
		if (inPersonCount > 0) parts.push(`${inPersonCount} in-person`)
		if (remoteCount > 0) parts.push(`${remoteCount} remote`)
		if (hybridCount > 0) parts.push(`${hybridCount} hybrid`)
		return parts
	}, [
		consultationCount,
		hasDaySessions,
		hybridCount,
		inPersonCount,
		notarizationCount,
		remoteCount,
		selectedDayAppointments.length,
	])

	function handleLayoutChange(next: "list" | "grid" | "calendar") {
		if (next === "list" || next === "calendar") onLayoutChange(next)
	}

	function handleSelectDate(date: Date | undefined) {
		if (!date) return
		setSelected(date)
		setCalendarDialogOpen(false)
	}

	const calendarNode = (
		<Calendar
			mode="single"
			required
			month={month}
			onMonthChange={setMonth}
			selected={selected}
			onSelect={handleSelectDate}
			modifiers={{
				sessionNotarization: sessionDayMarkers.notarizationOnly,
				sessionConsultation: sessionDayMarkers.consultationOnly,
				sessionMixed: sessionDayMarkers.mixed,
			}}
			modifiersClassNames={{
				sessionNotarization:
					"relative after:absolute after:bottom-1.5 after:left-1/2 after:z-20 after:size-1.5 after:-translate-x-1/2 after:rounded-full after:bg-sky-500 after:content-[''] data-[selected-single=true]:after:bg-sky-200",
				sessionConsultation:
					"relative after:absolute after:bottom-1.5 after:left-1/2 after:z-20 after:size-1.5 after:-translate-x-1/2 after:rounded-full after:bg-amber-500 after:content-[''] data-[selected-single=true]:after:bg-amber-200",
				sessionMixed:
					"relative before:absolute before:bottom-1.5 before:left-[calc(50%-0.28rem)] before:z-20 before:size-1.5 before:-translate-x-1/2 before:rounded-full before:bg-amber-500 before:content-[''] after:absolute after:bottom-1.5 after:left-[calc(50%+0.28rem)] after:z-20 after:size-1.5 after:-translate-x-1/2 after:rounded-full after:bg-sky-500 after:content-[''] data-[selected-single=true]:before:bg-amber-200 data-[selected-single=true]:after:bg-sky-200",
			}}
			className={cn(
				"mx-auto w-full max-w-md bg-transparent p-0 [--cell-radius:var(--radius-md)] [--cell-size:--spacing(11)] lg:max-w-none",
				"[&_[data-slot=calendar]]:w-full",
				"[&_button]:rounded-(--cell-radius)",
				"[&_button]:text-base [&_button]:tabular-nums",
				"[&_button]:transition-colors",
				"[&_button:not([data-selected-single=true]):hover]:bg-muted/80",
				"[&_button[data-selected-single=true]]:bg-primary",
				"[&_button[data-selected-single=true]]:text-primary-foreground",
				"[&_button[data-selected-single=true]]:font-semibold",
				"[&_button[data-selected-single=true]:hover]:bg-primary",
				"[&_button[data-selected-single=true]:hover]:text-primary-foreground"
			)}
			classNames={{
				root: "w-full",
				months: "relative w-full",
				month: "w-full gap-4",
				nav: "absolute inset-x-0 top-0 z-10 flex w-full items-center justify-between gap-1",
				button_previous: "size-10",
				button_next: "size-10",
				month_caption:
					"pointer-events-none relative z-0 flex h-10 w-full items-center justify-center px-12",
				caption_label: "truncate text-base font-semibold tracking-tight",
				table: "w-full",
				weekdays: "mb-1 w-full",
				weekday: "text-muted-foreground text-xs font-semibold tracking-[0.06em] uppercase",
				week: "mt-1.5 w-full",
				day: "aspect-square w-full p-0.5",
				today:
					"rounded-(--cell-radius) font-semibold [&_button]:font-semibold [&_button]:ring-2 [&_button]:ring-inset [&_button]:ring-primary data-[selected=true]:[&_button]:ring-primary-foreground",
				outside: "text-muted-foreground/40",
			}}
		/>
	)

	const calendarLegend = (
		<div className="bg-muted/40 mt-5 rounded-xl border px-4 py-3">
			<p className="text-foreground text-sm font-medium">
				{monthDayCount === 0
					? `Nothing scheduled in ${format(month, "MMMM")}`
					: `${formatCount(monthSessionCount, "session")} · ${formatCount(monthDayCount, "busy day")}`}
			</p>
			<ul className="text-muted-foreground mt-3 space-y-2.5 text-sm">
				<li className="flex items-center gap-2.5">
					<span className="size-2.5 shrink-0 rounded-full bg-sky-500" aria-hidden />
					Notarization
				</li>
				<li className="flex items-center gap-2.5">
					<span className="size-2.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
					Consultation
				</li>
				<li className="flex items-center gap-2.5">
					<span className="ring-primary size-4 shrink-0 rounded-md ring-2 ring-inset" aria-hidden />
					Today
				</li>
			</ul>
		</div>
	)

	return (
		<div className="from-card via-card to-muted/30 overflow-hidden rounded-2xl border bg-gradient-to-br shadow-xs">
			<div className="bg-muted/20 border-b px-5 py-4 sm:px-6">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div className="min-w-0 space-y-1">
						<p className="text-lg font-semibold tracking-tight sm:text-xl">Session calendar</p>
						<p className="text-muted-foreground text-sm">
							{monthDayCount === 0
								? `No sessions in ${format(month, "MMMM")}`
								: `${formatCount(monthSessionCount, "session")} on ${formatCount(monthDayCount, "day")} in ${format(month, "MMMM")}`}
						</p>
					</div>
					<div className="hidden sm:block">
						<ClientAppointmentsLayoutToggle
							layout={layout}
							onChange={handleLayoutChange}
							showCalendar
							showGrid={false}
						/>
					</div>
				</div>
			</div>

			<div className="grid lg:grid-cols-[minmax(22rem,26rem)_minmax(0,1fr)] lg:items-stretch">
				<aside className="hidden p-5 sm:p-6 lg:block lg:border-r">
					<p className="text-muted-foreground mb-3 text-sm font-medium">
						Pick a day to see its sessions
					</p>
					{calendarNode}
					{calendarLegend}
				</aside>

				<section className="flex min-h-0 min-w-0 flex-col lg:max-h-[min(48rem,80vh)]">
					<div className="bg-background/50 border-b px-4 py-2.5 sm:px-5">
						<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
							<div className="min-w-0">
								<div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
									<p className="text-muted-foreground text-xs font-medium">Selected day</p>
									<h3 className="text-base font-semibold tracking-tight sm:text-lg">
										{selectedHeading}
										{selectedYear ? (
											<span className="text-muted-foreground font-normal">, {selectedYear}</span>
										) : null}
									</h3>
								</div>
								<p className="text-muted-foreground mt-0.5 text-xs sm:text-sm">
									{daySummaryParts.length > 0
										? daySummaryParts.join(" · ")
										: "No sessions on this day"}
								</p>
							</div>

							<div className="flex w-full items-center gap-2 sm:w-auto">
								{hasDaySessions ? (
									<div className="relative min-w-0 flex-1 sm:w-full sm:max-w-xs sm:shrink-0">
										<HugeiconsIcon
											icon={SearchIcon}
											strokeWidth={2}
											className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
										/>
										<Input
											value={search}
											onChange={event => setSearch(event.target.value)}
											placeholder="Search client, document, or status…"
											className="h-9 pl-8 text-sm"
											aria-label="Search sessions on this day"
										/>
									</div>
								) : null}
								<Button
									type="button"
									variant="outline"
									size="icon-sm"
									className="shrink-0 lg:hidden"
									onClick={() => setCalendarDialogOpen(true)}
									aria-label="Open calendar filter"
									title="Open calendar filter"
								>
									<HugeiconsIcon icon={Calendar03FreeIcons} strokeWidth={2} className="size-4" />
								</Button>
							</div>
						</div>
					</div>

					<div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
						{!hasDaySessions ? (
							<div className="from-muted/40 to-muted/10 flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed bg-gradient-to-b px-6 text-center">
								<p className="text-base font-medium">No sessions this day</p>
								<p className="text-muted-foreground mt-2 max-w-sm text-sm leading-relaxed">
									Choose a day with a colored dot on the calendar to review scheduled sessions.
								</p>
							</div>
						) : !hasSearchResults ? (
							<div className="from-muted/40 to-muted/10 flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed bg-gradient-to-b px-6 text-center">
								<p className="text-base font-medium">No matching sessions</p>
								<p className="text-muted-foreground mt-2 max-w-sm text-sm leading-relaxed">
									Try another search term, or clear the search to see all sessions for this day.
								</p>
							</div>
						) : (
							pagedAppointments.map(appointment => (
								<AppointmentRow
									key={appointment.id}
									appointment={toRowAppointment(appointment)}
									variant="calendar"
									onConfirm={onConfirm}
									onSendQuote={onSendQuote}
									onCancel={onCancel}
									onJoinLobby={onJoinLobby}
									onReschedule={onReschedule}
									kycVerified={kycVerified}
									commissionBlocked={commissionBlocked}
								/>
							))
						)}
					</div>

					{hasSearchResults && totalPages > 1 ? (
						<div className="bg-background/60 border-t px-5 py-4 sm:px-6">
							<AppointmentsListPagination
								page={safePage}
								limit={DAY_PAGE_SIZE}
								total={filteredAppointments.length}
								totalPages={totalPages}
								onPageChange={setPage}
							/>
						</div>
					) : null}
				</section>
			</div>

			<Dialog open={calendarDialogOpen} onOpenChange={setCalendarDialogOpen}>
				<DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Choose a day</DialogTitle>
						<DialogDescription>Pick a date to filter your sessions.</DialogDescription>
					</DialogHeader>
					{calendarNode}
					{calendarLegend}
				</DialogContent>
			</Dialog>
		</div>
	)
}
