"use client"

import * as React from "react"
import {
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
	subMonths,
} from "date-fns"

import type { Appointment } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"
import { surfaceMark } from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"
import { isConsultationOnlyPurpose } from "@/features/profile/lib/account-role-badge"

import {
	groupTransactionsByDay,
	monthGridDays,
	TRANSACTION_STATUSES,
	transactionCounterpart,
	transactionDayKey,
	type CalendarTransaction,
	type TransactionStatus,
} from "../lib/transaction-calendar"
import { STATUS_LABEL, STATUS_STYLES } from "./transaction-status-badge"

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
/** Chips a day cell shows before folding the rest into "+n more". */
const CELL_CHIP_LIMIT = 2

function plural(count: number, word: string): string {
	return `${count} ${word}${count === 1 ? "" : "s"}`
}

export function TransactionsCalendar({
	appointments,
	loading,
	viewerId,
	onViewDetails,
	notarizationCompleteByAppointment,
}: {
	appointments: Appointment[]
	loading: boolean
	viewerId: string | undefined
	onViewDetails: (appointment: Appointment) => void
	/** Linked uploads that finished notarization, keyed by approved appointment id. */
	notarizationCompleteByAppointment?: ReadonlyMap<string, boolean>
}) {
	const [visibleStatuses, setVisibleStatuses] = React.useState<Set<TransactionStatus>>(
		() => new Set(TRANSACTION_STATUSES.map(s => s.key))
	)
	const [month, setMonth] = React.useState(() => startOfMonth(new Date()))
	const [selected, setSelected] = React.useState(() => new Date())

	const byDay = React.useMemo(
		() => groupTransactionsByDay(appointments, notarizationCompleteByAppointment),
		[appointments, notarizationCompleteByAppointment]
	)

	const visibleByDay = React.useMemo(() => {
		const next = new Map<string, CalendarTransaction[]>()
		for (const [key, list] of byDay) {
			const shown = list.filter(t => visibleStatuses.has(t.status))
			if (shown.length > 0) next.set(key, shown)
		}
		return next
	}, [byDay, visibleStatuses])

	const days = React.useMemo(() => monthGridDays(month), [month])
	const selectedTransactions = visibleByDay.get(transactionDayKey(selected)) ?? []

	function toggleStatus(status: TransactionStatus) {
		setVisibleStatuses(current => {
			const next = new Set(current)
			if (next.has(status) && next.size > 1) next.delete(status)
			else next.add(status)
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

	return (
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
							onClick={() => setMonth(m => subMonths(m, 1))}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
						</Button>
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label="Next month"
							onClick={() => setMonth(m => addMonths(m, 1))}
						>
							<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
						</Button>
					</div>
					<h2 className="text-lg font-semibold tracking-tight sm:text-xl" aria-live="polite">
						{format(month, "MMMM yyyy")}
					</h2>
					<div
						role="group"
						aria-label="Show statuses"
						className="ml-auto grid w-full grid-cols-3 gap-1 sm:flex sm:w-auto sm:items-center"
					>
						{TRANSACTION_STATUSES.map(status => {
							const on = visibleStatuses.has(status.key)
							return (
								<button
									key={status.key}
									type="button"
									aria-pressed={on}
									onClick={() => toggleStatus(status.key)}
									className={cn(
										"focus-visible:ring-ring/50 inline-flex h-9 min-w-0 items-center justify-center gap-1 rounded-full border px-2 text-[0.6875rem] font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] sm:text-xs",
										on
											? "border-border bg-background text-foreground"
											: "text-muted-foreground border-dashed opacity-60 hover:opacity-100"
									)}
								>
									<span
										className={cn("size-2 rounded-full", STATUS_STYLES[status.key].dot)}
										aria-hidden
									/>
									{status.label}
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
								key={key}
								type="button"
								role="gridcell"
								aria-selected={isSelected}
								aria-label={`${format(day, "EEEE, MMMM d")}${list.length ? `, ${plural(list.length, "transaction")}` : ""}`}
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
										{/* Phones: one dot per status that day. */}
										<span className="flex flex-wrap gap-0.5 px-1 sm:hidden" aria-hidden>
											{[...new Set(list.map(t => t.status))].map(status => (
												<span
													key={status}
													className={cn("size-1.5 rounded-full", STATUS_STYLES[status].dot)}
												/>
											))}
										</span>
										<span className="hidden flex-col gap-1 sm:flex" aria-hidden>
											{list.slice(0, CELL_CHIP_LIMIT).map(t => (
												<span
													key={t.appointment.id}
													className={cn(
														"block truncate rounded-md px-1.5 py-1 text-[0.6875rem] leading-tight",
														STATUS_STYLES[t.status].chip
													)}
												>
													<span className="flex items-center gap-1 font-semibold">
														<span className="size-1.5 shrink-0 rounded-full bg-current" />
														{STATUS_LABEL[t.status]}
													</span>
													<span
														className={cn(
															"block truncate opacity-90",
															STATUS_STYLES[t.status].title
														)}
													>
														{t.appointment.title}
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

			<TransactionsDayPanel
				day={selected}
				transactions={selectedTransactions}
				loading={loading}
				onDayChange={selectDay}
				viewerId={viewerId}
				onViewDetails={onViewDetails}
			/>
		</div>
	)
}

function TransactionsDayPanel({
	day,
	transactions,
	loading,
	onDayChange,
	viewerId,
	onViewDetails,
}: {
	day: Date
	transactions: CalendarTransaction[]
	loading: boolean
	onDayChange: (day: Date) => void
	viewerId: string | undefined
	onViewDetails: (appointment: Appointment) => void
}) {
	return (
		<aside
			aria-label="Transactions on the selected day"
			className="border-border bg-card flex min-h-0 flex-col rounded-2xl border lg:sticky lg:top-20 lg:self-start"
		>
			<header className="flex items-start justify-between gap-2 border-b p-4">
				<div>
					<h3 className="text-lg font-semibold tracking-tight">
						{format(day, "EEE, MMMM d, yyyy")}
					</h3>
					<p className="text-muted-foreground text-sm">
						{loading ? "Loading…" : plural(transactions.length, "transaction")}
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

			{/* Room for three cards; a fourth and beyond scroll inside the panel. */}
			<div className="max-h-[min(45rem,calc(100vh-12rem))] min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 [scrollbar-width:thin]">
				{loading ? (
					[0, 1].map(i => <Skeleton key={i} className="h-36 w-full rounded-xl" />)
				) : transactions.length === 0 ? (
					<p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">
						Nothing paid, completed, rescheduled or cancelled on this day.
					</p>
				) : (
					transactions.map(t => (
						<TransactionDayCard
							key={t.appointment.id}
							transaction={t}
							viewerId={viewerId}
							onViewDetails={onViewDetails}
						/>
					))
				)}
			</div>
		</aside>
	)
}

function TransactionDayCard({
	transaction,
	viewerId,
	onViewDetails,
}: {
	transaction: CalendarTransaction
	viewerId: string | undefined
	onViewDetails: (appointment: Appointment) => void
}) {
	const { appointment, status, start, end } = transaction
	const style = STATUS_STYLES[status]
	const consultation = isConsultationOnlyPurpose(appointment.appointmentPurpose)
	const counterpart = transactionCounterpart(appointment, viewerId)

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
					<span className="size-1.5 rounded-full bg-current" aria-hidden />
					{STATUS_LABEL[status]}
				</span>
				<span className="text-muted-foreground tabular-nums">
					{format(start, "h:mm a")} – {format(end, "h:mm a")}
				</span>
			</div>
			<h4 className={cn("leading-snug font-semibold", style.title)}>{appointment.title}</h4>
			{appointment.viewerIsGuestInvitee === true ? (
				<span
					className={cn(
						"inline-flex self-start rounded-md px-2 py-0.5 text-[0.6875rem] font-medium",
						surfaceMark.teal
					)}
				>
					{appointment.viewerInviteRole === "principal"
						? "Invited as principal"
						: appointment.viewerInviteRole === "witness"
							? "Invited as witness"
							: "Invited to sign"}
				</span>
			) : null}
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
					<dd>{consultation ? "Consultation" : "Notarization"}</dd>
				</div>
			</dl>
			<Button
				variant="outline"
				size="sm"
				className="w-full gap-2"
				onClick={() => onViewDetails(appointment)}
			>
				<HugeiconsIcon icon={ViewIcon} className="size-4" aria-hidden />
				View details
			</Button>
		</article>
	)
}
