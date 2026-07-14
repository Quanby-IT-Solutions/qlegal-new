"use client"

import * as React from "react"
import { format, isSameMonth, parseISO, startOfDay } from "date-fns"
import { SearchIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { Appointment } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Calendar } from "@/core/components/ui/calendar"
import { Input } from "@/core/components/ui/input"
import { cn } from "@/core/lib/utils"

import type { ClientAppointmentsLayout } from "../lib/client-appointments-layout"
import {
	NOTARIZATION_TYPE_LABELS,
	SESSION_MODE_LABELS,
	STATUS_LABELS,
} from "../lib/labels"
import { AppointmentsListPagination } from "./appointments-list-pagination"
import { ClientAppointmentCard } from "./client-appointment-card"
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

	const haystack = [
		appointment.enpName,
		appointment.title,
		appointment.description ?? "",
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

export function ClientAppointmentsCalendar({
	appointments,
	kycVerified,
	layout,
	onLayoutChange,
}: {
	appointments: Appointment[]
	kycVerified: boolean
	layout: ClientAppointmentsLayout
	onLayoutChange: (layout: ClientAppointmentsLayout) => void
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
			list.sort(
				(a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
			)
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

	const notarizationDays = React.useMemo(
		() =>
			[...appointmentsByDay.keys()].map(key => {
				const [year, monthNum, day] = key.split("-").map(Number)
				return new Date(year!, monthNum! - 1, day!)
			}),
		[appointmentsByDay]
	)

	const selectedDayAppointments = React.useMemo(() => {
		if (!selected) return []
		return appointmentsByDay.get(dayKey(selected)) ?? []
	}, [appointmentsByDay, selected])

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
			notarizationDays.filter(day => isSameMonth(day, month)).reduce((total, day) => {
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

	return (
		<div className="from-card via-card to-muted/40 overflow-hidden rounded-2xl border bg-gradient-to-br shadow-xs">
			<div className="border-b bg-muted/20 px-4 py-3 sm:px-5">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<div className="min-w-0 space-y-0.5">
						<p className="text-sm font-semibold tracking-tight">Session calendar</p>
						<p className="text-muted-foreground text-xs">
							{monthDayCount === 0
								? `No notarizations in ${format(month, "MMMM")}`
								: `${monthSessionCount} session${monthSessionCount === 1 ? "" : "s"} across ${monthDayCount} day${monthDayCount === 1 ? "" : "s"} in ${format(month, "MMMM")}`}
						</p>
					</div>
					<ClientAppointmentsLayoutToggle
						layout={layout}
						onChange={onLayoutChange}
						showCalendar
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
							hasNotarization: notarizationDays,
						}}
						modifiersClassNames={{
							hasNotarization:
								"relative after:absolute after:bottom-1 after:left-1/2 after:z-20 after:size-1.5 after:-translate-x-1/2 after:rounded-full after:bg-primary after:content-[''] data-[selected=true]:after:bg-primary-foreground",
						}}
						className={cn(
							"mx-auto w-full max-w-sm bg-transparent p-0 [--cell-radius:0px] [--cell-size:--spacing(9)] lg:max-w-none",
							"[&_[data-slot=calendar]]:w-full",
							"[&_button[data-selected-single=true]]:rounded-none",
							"[&_button[data-selected-single=true]]:bg-primary",
							"[&_button[data-selected-single=true]]:text-primary-foreground"
						)}
						classNames={{
							root: "w-full",
							months: "relative w-full",
							month: "w-full gap-3",
							nav: "absolute inset-x-0 top-0 z-10 flex w-full items-center justify-between",
							month_caption:
								"relative z-0 flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)",
							caption_label: "text-sm font-medium",
							table: "w-full",
							weekdays: "w-full",
							weekday: "text-[0.7rem] font-medium tracking-wide uppercase",
							week: "mt-1.5 w-full",
							day: "aspect-square w-full rounded-none p-0",
							today: "bg-transparent rounded-none",
						}}
					/>

					<div className="mt-4 grid grid-cols-2 gap-2">
						<div className="rounded-xl border bg-background/80 px-3 py-2.5">
							<p className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
								Busy days
							</p>
							<p className="mt-0.5 text-lg font-semibold tabular-nums">{monthDayCount}</p>
						</div>
						<div className="rounded-xl border bg-background/80 px-3 py-2.5">
							<p className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
								Sessions
							</p>
							<p className="mt-0.5 text-lg font-semibold tabular-nums">{monthSessionCount}</p>
						</div>
					</div>

					<div className="text-muted-foreground mt-3 flex items-center gap-2 text-xs">
						<span className="bg-primary size-1.5 rounded-full" aria-hidden />
						Marked days have notarizations
					</div>
				</aside>

				<section className="flex min-h-0 min-w-0 flex-col lg:max-h-[min(42rem,75vh)]">
					<div className="border-b bg-background/50 px-4 py-3 sm:px-5">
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
										placeholder="Search notary, document, or status…"
										className="h-9 pl-8"
										aria-label="Search sessions on this day"
									/>
								</div>
							) : null}
						</div>
					</div>

					<div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
						{!hasDaySessions ? (
							<div className="from-muted/40 to-muted/10 flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed bg-gradient-to-b px-6 text-center">
								<p className="text-sm font-medium">No notarizations this day</p>
								<p className="text-muted-foreground mt-1 max-w-xs text-xs leading-relaxed">
									Choose a day with a marker on the calendar to review your scheduled sessions.
								</p>
							</div>
						) : !hasSearchResults ? (
							<div className="from-muted/40 to-muted/10 flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed bg-gradient-to-b px-6 text-center">
								<p className="text-sm font-medium">No matching sessions</p>
								<p className="text-muted-foreground mt-1 max-w-xs text-xs leading-relaxed">
									Try another search term, or clear the search to see all sessions on this day.
								</p>
							</div>
						) : (
							pagedAppointments.map(appointment => (
								<div
									key={appointment.id}
									className="bg-card overflow-hidden rounded-xl border shadow-xs ring-1 ring-black/5"
								>
									<ClientAppointmentCard
										appointment={appointment}
										kycVerified={kycVerified}
										layout="list"
									/>
								</div>
							))
						)}
					</div>

					{hasSearchResults && totalPages > 1 ? (
						<div className="border-t bg-background/60 px-4 py-3 sm:px-5">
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
