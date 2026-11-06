"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	ArrowLeft01Icon,
	ArrowRight01Icon,
	Calendar03Icon,
	Cancel01Icon,
	Clock01Icon,
	Copy01Icon,
	File01Icon,
	MoreHorizontalIcon,
	Pdf01Icon,
	Search01Icon,
	ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { addDays, addWeeks, format, isSameDay, isToday, startOfWeek } from "date-fns"
import { toast } from "sonner"

import type { Appointment } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from "@/core/components/ui/input-group"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { AppointmentPaymentReceiptDisclosure } from "@/features/appointments/components/appointment-payment-receipt-disclosure"
import { DocumentReviewPagination } from "@/features/document-review/components/document-review-pagination"
import { clampPage } from "@/features/document-review/lib/document-review-pagination"
import { isConsultationOnlyPurpose } from "@/features/profile/lib/account-role-badge"

import {
	transactionCounterpart,
	transactionStart,
	transactionStatus,
	type TransactionStatus,
} from "../lib/transaction-calendar"
import { STATUS_STYLES, TransactionStatusBadge } from "./transaction-status-badge"

const PAGE_SIZE = 10

type SortOrder = "newest" | "oldest"

const SORT_LABELS: Record<SortOrder, string> = {
	newest: "Date (Newest)",
	oldest: "Date (Oldest)",
}

type ListedTransaction = {
	appointment: Appointment
	status: TransactionStatus
	start: Date
}

function matchesSearch(appointment: Appointment, query: string): boolean {
	const terms = query.toLocaleLowerCase().split(/\s+/).filter(Boolean)
	if (terms.length === 0) return true
	const haystack = [appointment.title, appointment.clientName, appointment.enpName]
		.join(" ")
		.toLocaleLowerCase()
	return terms.every(term => haystack.includes(term))
}

/**
 * The paid / rescheduled / cancelled bookings as rows.
 *
 * Same bookings as the calendar, for when the notary wants to scan and search rather than
 * look at a month. The week strip narrows to one day; with no day picked every booking
 * shows, newest first.
 */
export function TransactionsList({
	appointments,
	loading,
	viewerId,
	uploadAction,
	onViewDetails,
}: {
	appointments: Appointment[]
	loading: boolean
	viewerId: string | undefined
	uploadAction: React.ReactNode
	onViewDetails: (appointment: Appointment) => void
}) {
	const [search, setSearch] = React.useState("")
	const deferredSearch = React.useDeferredValue(search)
	const [weekStart, setWeekStart] = React.useState(() => startOfWeek(new Date()))
	const [day, setDay] = React.useState<Date | null>(null)
	const [sort, setSort] = React.useState<SortOrder>("newest")
	const [page, setPage] = React.useState(1)

	const transactions = React.useMemo(() => {
		const rows: ListedTransaction[] = []
		for (const appointment of appointments) {
			const status = transactionStatus(appointment)
			const start = transactionStart(appointment)
			if (!status || !start) continue
			if (day && !isSameDay(start, day)) continue
			if (!matchesSearch(appointment, deferredSearch)) continue
			rows.push({ appointment, status, start })
		}
		rows.sort((a, b) =>
			sort === "newest"
				? b.start.getTime() - a.start.getTime()
				: a.start.getTime() - b.start.getTime()
		)
		return rows
	}, [appointments, day, deferredSearch, sort])

	React.useEffect(() => {
		setPage(1)
	}, [day, deferredSearch, sort])

	const currentPage = clampPage(page, transactions.length, PAGE_SIZE)
	const pageRows = transactions.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
	const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

	return (
		<div className="space-y-4">
			<div className="flex flex-col gap-3 xl:flex-row xl:items-center">
				<InputGroup className="bg-card h-12 w-full rounded-xl xl:max-w-md xl:flex-1">
					<InputGroupAddon aria-hidden>
						<HugeiconsIcon icon={Search01Icon} className="size-4" />
					</InputGroupAddon>
					<InputGroupInput
						type="search"
						value={search}
						onChange={event => setSearch(event.target.value)}
						onKeyDown={event => {
							if (event.key === "Escape") setSearch("")
						}}
						placeholder="Search client or document…"
						aria-label="Search by client or document name"
						className="[&::-webkit-search-cancel-button]:hidden"
					/>
					{search ? (
						<InputGroupAddon align="inline-end">
							<InputGroupButton
								size="icon-xs"
								aria-label="Clear search"
								onClick={() => setSearch("")}
							>
								<HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
							</InputGroupButton>
						</InputGroupAddon>
					) : null}
				</InputGroup>

				<div className="border-border bg-card flex min-w-0 flex-1 flex-wrap items-center gap-2 rounded-xl border px-3 py-2">
					<HugeiconsIcon
						icon={Calendar03Icon}
						className="text-muted-foreground size-5 shrink-0"
						aria-hidden
					/>
					<span className="w-28 shrink-0 text-sm font-medium">
						{format(addDays(weekStart, 3), "MMMM yyyy")}
					</span>
					<div className="flex shrink-0">
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label="Previous week"
							onClick={() => setWeekStart(w => addWeeks(w, -1))}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
						</Button>
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label="Next week"
							onClick={() => setWeekStart(w => addWeeks(w, 1))}
						>
							<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
						</Button>
					</div>
					<div
						role="group"
						aria-label="Pick a day"
						className="grid min-w-0 flex-1 grid-cols-7 gap-0.5"
					>
						{weekDays.map(date => {
							const selected = day !== null && isSameDay(date, day)
							return (
								<button
									key={date.toISOString()}
									type="button"
									aria-pressed={selected}
									aria-label={format(date, "EEEE, MMMM d")}
									onClick={() => setDay(selected ? null : date)}
									className={cn(
										"focus-visible:ring-ring/50 flex flex-col items-center rounded-lg px-1 py-1 text-xs outline-none transition-colors focus-visible:ring-[3px]",
										selected
											? "bg-primary/10 text-primary"
											: "text-muted-foreground hover:bg-muted hover:text-foreground"
									)}
								>
									<span>{format(date, "EEE")}</span>
									<span
										className={cn(
											"text-base font-semibold tabular-nums",
											!selected && "text-foreground",
											isToday(date) && !selected && "text-primary"
										)}
									>
										{format(date, "d")}
									</span>
								</button>
							)
						})}
					</div>
				</div>

				<div className="shrink-0">{uploadAction}</div>
			</div>

			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-muted-foreground text-sm">
					{loading
						? "Loading…"
						: `${transactions.length} transaction${transactions.length === 1 ? "" : "s"}`}
					{day ? (
						<>
							{" on "}
							<span className="text-foreground font-medium">{format(day, "MMM d, yyyy")}</span>
							<Button
								variant="link"
								size="sm"
								className="h-auto px-1.5"
								onClick={() => setDay(null)}
							>
								Show all dates
							</Button>
						</>
					) : null}
				</p>
				<div className="flex items-center gap-2 text-sm">
					<span className="text-muted-foreground">Sort by</span>
					<DropdownMenu>
						<DropdownMenuTrigger
							render={
								<Button variant="outline" size="sm" className="h-9 gap-2">
									{SORT_LABELS[sort]}
									<HugeiconsIcon icon={ArrowDown01Icon} className="size-4 opacity-60" />
								</Button>
							}
						/>
						<DropdownMenuContent align="end" className="w-44">
							<DropdownMenuRadioGroup value={sort} onValueChange={v => setSort(v as SortOrder)}>
								{(Object.keys(SORT_LABELS) as SortOrder[]).map(key => (
									<DropdownMenuRadioItem key={key} value={key}>
										{SORT_LABELS[key]}
									</DropdownMenuRadioItem>
								))}
							</DropdownMenuRadioGroup>
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			</div>

			{loading ? (
				<div className="space-y-3">
					{[0, 1, 2].map(i => (
						<Skeleton key={i} className="h-32 w-full rounded-2xl" />
					))}
				</div>
			) : transactions.length === 0 ? (
				<div className="text-muted-foreground rounded-2xl border border-dashed p-10 text-center text-sm">
					{deferredSearch.trim()
						? `No transactions match “${deferredSearch.trim()}”.`
						: day
							? "Nothing paid, rescheduled or cancelled on this day."
							: "No paid, rescheduled or cancelled transactions yet."}
				</div>
			) : (
				<>
					<ul className="space-y-3">
						{pageRows.map(row => (
							<li key={row.appointment.id}>
								<TransactionRow
									transaction={row}
									viewerId={viewerId}
									onViewDetails={onViewDetails}
								/>
							</li>
						))}
					</ul>
					<DocumentReviewPagination
						page={currentPage}
						pageSize={PAGE_SIZE}
						total={transactions.length}
						onPageChange={setPage}
					/>
				</>
			)}
		</div>
	)
}

function TransactionRow({
	transaction,
	viewerId,
	onViewDetails,
}: {
	transaction: ListedTransaction
	viewerId: string | undefined
	onViewDetails: (appointment: Appointment) => void
}) {
	const { appointment, status, start } = transaction
	const counterpart = transactionCounterpart(appointment, viewerId)
	const consultation = isConsultationOnlyPurpose(appointment.appointmentPurpose)
	const openDetails = () => onViewDetails(appointment)

	async function copyReference() {
		try {
			await navigator.clipboard.writeText(appointment.id)
			toast.success("Reference ID copied")
		} catch {
			toast.error("Could not copy the reference ID")
		}
	}

	return (
		<article className="border-border bg-card flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:p-5">
			<div className="flex min-w-0 flex-1 gap-4">
				<span
					className={cn(
						"flex size-14 shrink-0 items-center justify-center rounded-xl",
						status === "paid"
							? "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400"
							: "bg-primary/10 text-primary"
					)}
					aria-hidden
				>
					<HugeiconsIcon icon={Pdf01Icon} className="size-7" strokeWidth={1.6} />
				</span>
				<div className="min-w-0 space-y-1">
					<h3 className="truncate text-base font-semibold sm:text-lg">
						<button
							type="button"
							onClick={openDetails}
							className={cn("text-left hover:underline", STATUS_STYLES[status].title)}
						>
							{appointment.title}
						</button>
					</h3>
					<p className="text-muted-foreground truncate text-sm">
						{counterpart.role}: {counterpart.name}
					</p>
					<p className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-1 pt-1 text-sm">
						<span className="inline-flex items-center gap-1.5">
							<HugeiconsIcon icon={File01Icon} className="size-4" aria-hidden />
							{consultation ? "Consultation" : "Notarization"}
						</span>
						<span className="inline-flex items-center gap-1.5">
							<HugeiconsIcon icon={Calendar03Icon} className="size-4" aria-hidden />
							{format(start, "MMM d, yyyy")}
						</span>
						<span className="inline-flex items-center gap-1.5 tabular-nums">
							<HugeiconsIcon icon={Clock01Icon} className="size-4" aria-hidden />
							{format(start, "h:mm a")}
						</span>
					</p>
				</div>
			</div>

			<div className="flex shrink-0 flex-col items-stretch gap-3 sm:items-end">
				<TransactionStatusBadge status={status} className="self-start sm:self-end" />
				<div className="flex flex-wrap items-center gap-2">
					<Button variant="outline" className="gap-2" onClick={openDetails}>
						<HugeiconsIcon icon={ViewIcon} className="size-4" aria-hidden />
						View details
					</Button>
					{appointment.status === "ended" ? (
						<AppointmentPaymentReceiptDisclosure
							isConsultation={appointment.appointmentPurpose === "consultation"}
							appointmentId={appointment.id}
							appointmentTitle={appointment.title}
							status={appointment.status}
							variant="compact"
							presentation="dialog"
							billingArrangementFeePhp={appointment.quoteExternalPaidFeePhp}
						/>
					) : null}
					<DropdownMenu>
						<DropdownMenuTrigger
							render={<Button variant="outline" size="icon" aria-label="More actions" />}
						>
							<HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end" className="w-48">
							<DropdownMenuItem onClick={openDetails}>
								<HugeiconsIcon icon={ViewIcon} className="size-4" />
								View details
							</DropdownMenuItem>
							<DropdownMenuItem onClick={() => void copyReference()}>
								<HugeiconsIcon icon={Copy01Icon} className="size-4" />
								Copy reference ID
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			</div>
		</article>
	)
}
