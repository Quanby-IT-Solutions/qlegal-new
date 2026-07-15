"use client"

import * as React from "react"
import { SearchIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format, isSameMonth, parseISO, startOfDay } from "date-fns"

import type { Appointment } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Calendar } from "@/core/components/ui/calendar"
import { Input } from "@/core/components/ui/input"
import { cn } from "@/core/lib/utils"

import { toRowAppointment, type AppointmentRowModel } from "../lib/appointment-row-model"
import type { EnpAppointmentsLayout } from "../lib/enp-appointments-layout"
import { NOTARIZATION_TYPE_LABELS, SESSION_MODE_LABELS, STATUS_LABELS } from "../lib/labels"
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
		SESSION_MODE_LABELS[appointment.sessionMode],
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

export function EnpAppointmentsCalendar({
	appointments,
	layout,
	onLayoutChange,
	onConfirm,
	onSendQuote,
	onCancel,
	onJoinLobby,
	kycVerified,
	commissionBlocked,
}: {
	appointments: Appointment[]
	layout: EnpAppointmentsLayout
	onLayoutChange: (layout: EnpAppointmentsLayout) => void
	onConfirm: (id: string) => void
	onSendQuote: (appointment: AppointmentRowModel) => void
	onCancel: (id: string) => void
	onJoinLobby: (id: string) => void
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
			list.sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
		}
		return map
	}, [appointments])

	const [selected, setSelected] = React.useState<Date | undefined>(() =>
		pickInitialSelectedDay(appointmentsByDay, new Date())
	)
	const [month, setMonth] = React.useState<Date>(() => selected ?? new Date())
	const [search, setSearch] = React.useState("")
	const [page, setPage] = React.useState(1)
	const deferredSearch = React.useDeferredValue(search)

	React.useEffect(() => {
		if (appointmentsByDay.size === 0) return
		setSelected(prev => {
			if (prev && appointmentsByDay.has(dayKey(prev))) return prev
			return pickInitialSelectedDay(appointmentsByDay, new Date())
		})
	}, [appointmentsByDay])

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

	const notarizationDays = React.useMemo(
		() =>
			datesFromDayKeys(appointmentsByDay.keys()),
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
			notarizationDays
				.filter(day => isSameMonth(day, month))
				.reduce((total, day) => {
					return total + (appointmentsByDay.get(dayKey(day))?.length ?? 0)
				}, 0),
		[appointmentsByDay, month, notarizationDays]
	)

	const monthDayCount = React.useMemo(
		() => notarizationDays.filter(day => isSameMonth(day, month)).length,
		[month, notarizationDays]
	)

	const selectedLabel = selected ? format(selected, "EEEE") : "Select a day"
	const selectedDateLabel = selected ? format(selected, "MMM d, yyyy") : null

	const remoteCount = selectedDayAppointments.filter(a => a.sessionMode === "remote").length
	const inPersonCount = selectedDayAppointments.filter(a => a.sessionMode === "in_person").length
	const hasDaySessions = selectedDayAppointments.length > 0
	const hasSearchResults = filteredAppointments.length > 0

	function handleLayoutChange(next: "list" | "grid" | "calendar") {
		if (next === "list" || next === "calendar") onLayoutChange(next)
	}

	return (
		<div className="from-card via-card to-muted/40 overflow-hidden rounded-2xl border bg-gradient-to-br shadow-xs">
			<div className="bg-muted/20 border-b px-4 py-3 sm:px-5">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<div className="min-w-0 space-y-0.5">
						<p className="text-sm font-semibold tracking-tight">Session calendar</p>
						<p className="text-muted-foreground text-xs">
							{monthDayCount === 0
								? `No sessions in ${format(month, "MMMM")}`
								: `${monthSessionCount} session${monthSessionCount === 1 ? "" : "s"} across ${monthDayCount} day${monthDayCount === 1 ? "" : "s"} in ${format(month, "MMMM")}`}
						</p>
					</div>
					<ClientAppointmentsLayoutToggle
						layout={layout}
						onChange={handleLayoutChange}
						showCalendar
						showGrid={false}
					/>
				</div>
			</div>

			<div className="grid lg:grid-cols-[minmax(17rem,20rem)_minmax(0,1fr)] lg:items-stretch">
				<aside className="border-b p-4 sm:p-5 lg:border-r lg:border-b-0">
					<Calendar
						mode="single"
						required
						month={month}
						onMonthChange={setMonth}
						selected={selected}
						onSelect={date => {
							if (!date) return
							setSelected(date)
						}}
						modifiers={{
							sessionNotarization: sessionDayMarkers.notarizationOnly,
							sessionConsultation: sessionDayMarkers.consultationOnly,
							sessionMixed: sessionDayMarkers.mixed,
						}}
						modifiersClassNames={{
							sessionNotarization:
								"relative after:absolute after:bottom-1 after:left-1/2 after:z-20 after:size-1 after:-translate-x-1/2 after:rounded-full after:bg-primary after:content-[''] data-[selected-single=true]:after:bg-primary-foreground",
							sessionConsultation:
								"relative after:absolute after:bottom-1 after:left-1/2 after:z-20 after:size-1 after:-translate-x-1/2 after:rounded-full after:bg-muted-foreground after:content-[''] data-[selected-single=true]:after:bg-primary-foreground/70",
							sessionMixed:
								"relative before:absolute before:bottom-1 before:left-[calc(50%-0.2rem)] before:z-20 before:size-1 before:-translate-x-1/2 before:rounded-full before:bg-muted-foreground before:content-[''] after:absolute after:bottom-1 after:left-[calc(50%+0.2rem)] after:z-20 after:size-1 after:-translate-x-1/2 after:rounded-full after:bg-primary after:content-[''] data-[selected-single=true]:before:bg-primary-foreground/70 data-[selected-single=true]:after:bg-primary-foreground",
						}}
						className={cn(
							"mx-auto w-full max-w-sm bg-transparent p-0 [--cell-radius:var(--radius-md)] [--cell-size:--spacing(8)] lg:max-w-none",
							"[&_[data-slot=calendar]]:w-full",
							"[&_button]:rounded-(--cell-radius)",
							"[&_button]:text-[13px] [&_button]:tabular-nums",
							"[&_button]:transition-colors",
							"[&_button:not([data-selected-single=true]):hover]:bg-muted/80",
							"[&_button[data-selected-single=true]]:bg-primary",
							"[&_button[data-selected-single=true]]:text-primary-foreground",
							"[&_button[data-selected-single=true]]:font-medium",
							"[&_button[data-selected-single=true]:hover]:bg-primary",
							"[&_button[data-selected-single=true]:hover]:text-primary-foreground"
						)}
						classNames={{
							root: "w-full",
							months: "relative w-full",
							month: "w-full gap-3",
							nav: "absolute inset-x-0 top-0 z-10 flex w-full items-center justify-between gap-1",
							month_caption:
								"pointer-events-none relative z-0 flex h-(--cell-size) w-full items-center justify-center px-[calc(var(--cell-size)+0.5rem)]",
							caption_label: "truncate text-[13px] font-semibold tracking-tight",
							table: "w-full",
							weekdays: "mb-0.5 w-full",
							weekday:
								"text-muted-foreground/70 text-[0.65rem] font-medium tracking-[0.08em] uppercase",
							week: "mt-1 w-full",
							day: "aspect-square w-full p-0.5",
							today:
								"rounded-(--cell-radius) font-semibold [&_button]:font-semibold [&_button]:ring-2 [&_button]:ring-inset [&_button]:ring-primary data-[selected=true]:[&_button]:ring-primary-foreground",
							outside: "text-muted-foreground/40",
						}}
					/>

					<div className="mt-3 flex items-center gap-3 text-xs">
						<div className="text-muted-foreground flex min-w-0 flex-1 items-baseline gap-1.5">
							<span className="shrink-0 tracking-wide uppercase">Busy days</span>
							<span className="text-foreground font-semibold tabular-nums">{monthDayCount}</span>
						</div>
						<div className="bg-border h-3 w-px shrink-0" aria-hidden />
						<div className="text-muted-foreground flex min-w-0 flex-1 items-baseline gap-1.5">
							<span className="shrink-0 tracking-wide uppercase">Sessions</span>
							<span className="text-foreground font-semibold tabular-nums">
								{monthSessionCount}
							</span>
						</div>
					</div>

					<div className="text-muted-foreground mt-2 flex flex-col gap-1.5 text-xs">
						<div className="flex items-center gap-2">
							<span className="bg-primary size-1 rounded-full" aria-hidden />
							Notarization session
						</div>
						<div className="flex items-center gap-2">
							<span className="bg-muted-foreground size-1 rounded-full" aria-hidden />
							Consultation session
						</div>
						<div className="flex items-center gap-2">
							<span
								className="ring-primary size-3 shrink-0 rounded-[3px] ring-2 ring-inset"
								aria-hidden
							/>
							Outlined day is today
						</div>
					</div>
				</aside>

				<section className="flex min-h-0 min-w-0 flex-col lg:max-h-[min(42rem,75vh)]">
					<div className="bg-background/50 border-b px-4 py-3 sm:px-5">
						<div className="flex flex-col gap-3">
							<div className="flex flex-wrap items-end justify-between gap-3">
								<div className="min-w-0">
									<p className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
										Selected day
									</p>
									<div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
										<h3 className="text-base font-semibold tracking-tight sm:text-lg">
											{selectedLabel}
										</h3>
										{selectedDateLabel ? (
											<span className="text-muted-foreground text-sm">{selectedDateLabel}</span>
										) : null}
									</div>
								</div>
								<div className="flex flex-wrap items-center gap-1.5">
									<Badge variant="secondary" className="font-medium tabular-nums">
										{selectedDayAppointments.length} session
										{selectedDayAppointments.length === 1 ? "" : "s"}
									</Badge>
									{consultationCount > 0 ? (
										<Badge variant="outline" className="font-normal">
											{consultationCount} Consultation
										</Badge>
									) : null}
									{notarizationCount > 0 && consultationCount > 0 ? (
										<Badge variant="outline" className="font-normal">
											{notarizationCount} Notarization
										</Badge>
									) : null}
									{inPersonCount > 0 ? (
										<Badge variant="outline" className="font-normal">
											{inPersonCount} {SESSION_MODE_LABELS.in_person}
										</Badge>
									) : null}
									{remoteCount > 0 ? (
										<Badge variant="outline" className="font-normal">
											{remoteCount} {SESSION_MODE_LABELS.remote}
										</Badge>
									) : null}
								</div>
							</div>

							{hasDaySessions ? (
								<div className="relative max-w-md">
									<HugeiconsIcon
										icon={SearchIcon}
										strokeWidth={2}
										className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
									/>
									<Input
										value={search}
										onChange={event => setSearch(event.target.value)}
										placeholder="Search client, document, or status…"
										className="h-9 pl-8"
										aria-label="Search sessions on this day"
									/>
								</div>
							) : null}
						</div>
					</div>

					<div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 sm:p-4">
						{!hasDaySessions ? (
							<div className="from-muted/40 to-muted/10 flex min-h-32 flex-col items-center justify-center rounded-xl border border-dashed bg-gradient-to-b px-6 text-center">
								<p className="text-sm font-medium">No sessions this day</p>
								<p className="text-muted-foreground mt-1 max-w-xs text-xs leading-relaxed">
									Choose a day with a marker on the calendar to review your scheduled sessions.
								</p>
							</div>
						) : !hasSearchResults ? (
							<div className="from-muted/40 to-muted/10 flex min-h-32 flex-col items-center justify-center rounded-xl border border-dashed bg-gradient-to-b px-6 text-center">
								<p className="text-sm font-medium">No matching sessions</p>
								<p className="text-muted-foreground mt-1 max-w-xs text-xs leading-relaxed">
									Try another search term, or clear the search to see all sessions on this day.
								</p>
							</div>
						) : (
							pagedAppointments.map(appointment => (
								<AppointmentRow
									key={appointment.id}
									appointment={toRowAppointment(appointment)}
									onConfirm={onConfirm}
									onSendQuote={onSendQuote}
									onCancel={onCancel}
									onJoinLobby={onJoinLobby}
									kycVerified={kycVerified}
									commissionBlocked={commissionBlocked}
								/>
							))
						)}
					</div>

					{hasSearchResults && totalPages > 1 ? (
						<div className="bg-background/60 border-t px-4 py-3 sm:px-5">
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
		</div>
	)
}
