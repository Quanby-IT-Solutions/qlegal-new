"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import {
	ArrowDown01Icon,
	Calendar03Icon,
	Cancel01Icon,
	MoreHorizontalIcon,
	Search01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format, isSameDay } from "date-fns"
import { toast } from "sonner"

import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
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
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { AppointmentPaymentReceiptDisclosure } from "@/features/appointments/components/appointment-payment-receipt-disclosure"
import { DocumentReviewPagination } from "@/features/document-review/components/document-review-pagination"
import { clampPage } from "@/features/document-review/lib/document-review-pagination"
import { isConsultationOnlyPurpose } from "@/features/profile/lib/account-role-badge"

import {
	buildClientTransactionRows,
	type ClientTransactionRow,
} from "../lib/client-transaction-rows"
import {
	transactionCounterpart,
	transactionStart,
	transactionStatus,
	type TransactionStatus,
} from "../lib/transaction-calendar"
import { StatusPill } from "./client-status-pill"
import { STATUS_STYLES, TransactionStatusBadge } from "./transaction-status-badge"

const PAGE_SIZE = 10

type SortOrder = "newest" | "oldest"

const SORT_LABELS: Record<SortOrder, string> = {
	newest: "Date (Newest)",
	oldest: "Date (Oldest)",
}

type ListedTransaction =
	| {
			kind: "appointment"
			appointment: Appointment
			status: TransactionStatus
			start: Date
	  }
	| {
			kind: "upload"
			upload: ClientTransactionRow
			start: Date | null
	  }

function listedKey(row: ListedTransaction): string {
	return row.kind === "appointment" ? row.appointment.id : row.upload.id
}

function listedTime(row: ListedTransaction): number | null {
	return row.start ? row.start.getTime() : null
}

/** ENP self-upload rows match the search on the document title or the assigned notary. */
function uploadMatchesSearch(upload: ClientTransactionRow, query: string): boolean {
	const terms = query.toLocaleLowerCase().split(/\s+/).filter(Boolean)
	if (terms.length === 0) return true
	const haystack = [upload.title, upload.enpName, upload.reference].join(" ").toLocaleLowerCase()
	return terms.every(term => haystack.includes(term))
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
	viewControls,
	renderCalendar,
	renderDayStrip,
	onViewDetails,
	filterSlot,
	extraActiveFilters = 0,
	selfUploads = [],
}: {
	appointments: Appointment[]
	loading: boolean
	viewerId: string | undefined
	renderCalendar?: (filters: {
		matches: (appointment: Appointment) => boolean
		day: Date | null
	}) => React.ReactNode
	/**
	 * Mobile list view: a collapsed calendar (week strip) above the rows. Picking a day
	 * narrows the rows to it, the same as the Date filter.
	 */
	renderDayStrip?: (args: {
		matchesQuery: (appointment: Appointment) => boolean
		day: Date | null
		onSelectDay: (day: Date) => void
	}) => React.ReactNode
	viewControls?: React.ReactNode
	onViewDetails: (appointment: Appointment) => void
	/** Extra controls shown first in the Filters modal (e.g. the service tabs). */
	filterSlot?: React.ReactNode
	/** Counted into the Filters badge, for filters that live in `filterSlot`. */
	extraActiveFilters?: number
	/**
	 * Documents the ENP uploaded for themselves (as the client of another notary). They are
	 * listed beside the appointments in List View with the same status the client sees
	 * ("For Review", "Quote sent", ...) until their booking shows up as an appointment row.
	 */
	selfUploads?: DocumentReviewRequest[]
}) {
	const [filtersOpen, setFiltersOpen] = React.useState(false)
	const [search, setSearch] = React.useState("")
	const deferredSearch = React.useDeferredValue(search)
	const [datePickerOpen, setDatePickerOpen] = React.useState(false)
	const [day, setDay] = React.useState<Date | null>(null)
	const [sort, setSort] = React.useState<SortOrder>("newest")
	const [page, setPage] = React.useState(1)
	const router = useRouter()
	const openUpload = React.useCallback(
		(uploadId: string) => {
			router.push(`/upload-document/${uploadId}?from=transactions` as Route)
		},
		[router]
	)

	const matches = React.useCallback(
		(appointment: Appointment) => {
			const start = transactionStart(appointment)
			return (
				(!day || Boolean(start && isSameDay(start, day))) &&
				matchesSearch(appointment, deferredSearch)
			)
		},
		[day, deferredSearch]
	)
	const matchesQuery = React.useCallback(
		(appointment: Appointment) => matchesSearch(appointment, deferredSearch),
		[deferredSearch]
	)

	const transactions = React.useMemo(() => {
		const rows: ListedTransaction[] = []
		// Appointments the list can show; a self-upload whose booking is one of these is not
		// repeated as an upload row (same dedupe as the client Transactions list).
		const shownAppointments: Appointment[] = []
		for (const appointment of appointments) {
			const status = transactionStatus(appointment)
			const start = transactionStart(appointment)
			if (!status || !start) continue
			shownAppointments.push(appointment)
			if (!matches(appointment)) continue
			rows.push({ kind: "appointment", appointment, status, start })
		}
		if (selfUploads.length > 0) {
			const uploadById = new Map(selfUploads.map(upload => [upload.id, upload]))
			for (const upload of buildClientTransactionRows(shownAppointments, selfUploads)) {
				if (upload.source !== "upload" || !upload.uploadId) continue
				if (day && !(upload.start && isSameDay(upload.start, day))) continue
				if (!uploadMatchesSearch(upload, deferredSearch)) continue
				if (!uploadById.has(upload.uploadId)) continue
				rows.push({ kind: "upload", upload, start: upload.start })
			}
		}
		rows.sort((a, b) => {
			const ta = listedTime(a)
			const tb = listedTime(b)
			if (ta === null && tb === null) return 0
			if (ta === null) return 1
			if (tb === null) return -1
			return sort === "newest" ? tb - ta : ta - tb
		})
		return rows
	}, [appointments, matches, sort, selfUploads, day, deferredSearch])

	React.useEffect(() => {
		setPage(1)
	}, [day, deferredSearch, sort])

	const currentPage = clampPage(page, transactions.length, PAGE_SIZE)
	const pageRows = transactions.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
	const activeFilters = Number(day !== null) + Number(sort !== "newest") + extraActiveFilters

	return (
		<div className="space-y-4">
			<div className="flex flex-row flex-wrap items-center gap-2">
				<Button
					variant="outline"
					className="h-10 shrink-0 gap-2"
					onClick={() => setFiltersOpen(true)}
				>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.75"
						className="size-4"
						aria-hidden="true"
					>
						<path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" />
					</svg>
					Filters
					{activeFilters > 0 && (
						<span className="bg-primary/10 text-primary rounded-full px-1.5 text-xs font-semibold">
							{activeFilters}
						</span>
					)}
				</Button>
				<InputGroup className="bg-card h-10 min-w-0 flex-1 rounded-xl">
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

				<div className="hidden shrink-0 lg:block">{viewControls}</div>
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
			</div>

			<Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
				<DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Filter transactions</DialogTitle>
						<DialogDescription>
							Choose a date and sort order. Changes apply immediately.
						</DialogDescription>
					</DialogHeader>
					{filterSlot}
					<div className="lg:hidden" onClick={() => setFiltersOpen(false)}>
						{viewControls}
					</div>
					<div className="space-y-2">
						<label htmlFor="enp-transaction-filter-date" className="text-sm font-medium">
							Date
						</label>
						<Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
							<PopoverTrigger
								render={
									<Button
										id="enp-transaction-filter-date"
										variant="outline"
										className="h-10 w-full justify-start gap-2 text-left font-normal"
									/>
								}
							>
								<HugeiconsIcon icon={Calendar03Icon} className="size-4 shrink-0" aria-hidden />
								<span className="flex-1">{day ? format(day, "MMM d, yyyy") : "All dates"}</span>
								<HugeiconsIcon
									icon={ArrowDown01Icon}
									className="text-muted-foreground size-4"
									aria-hidden
								/>
							</PopoverTrigger>
							<PopoverContent align="start" className="w-auto max-w-[calc(100vw-3rem)] p-0">
								<Calendar
									mode="single"
									selected={day ?? undefined}
									defaultMonth={day ?? new Date()}
									onSelect={date => {
										setDay(date ?? null)
										setDatePickerOpen(false)
									}}
								/>
							</PopoverContent>
						</Popover>
						<div className="flex gap-2">
							<Button variant="ghost" size="sm" aria-pressed={!day} onClick={() => setDay(null)}>
								All dates
							</Button>
							<Button
								variant="ghost"
								size="sm"
								aria-pressed={Boolean(day && isSameDay(day, new Date()))}
								onClick={() => setDay(new Date())}
							>
								Today
							</Button>
						</div>
					</div>
					<div className="space-y-2 text-sm">
						<span className="block font-medium">Sort by</span>
						<DropdownMenu>
							<DropdownMenuTrigger
								render={
									<Button variant="outline" size="sm" className="h-10 w-full justify-between gap-2">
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
					<div className="flex items-center justify-between gap-2 border-t pt-4">
						<Button
							variant="outline"
							onClick={() => {
								setDay(null)
								setSort("newest")
							}}
						>
							Reset filters
						</Button>
						<Button onClick={() => setFiltersOpen(false)}>Done</Button>
					</div>
				</DialogContent>
			</Dialog>
			{renderDayStrip ? renderDayStrip({ matchesQuery, day, onSelectDay: setDay }) : null}
			{renderCalendar ? (
				renderCalendar({ matches, day })
			) : loading ? (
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
					<div className="bg-card hidden overflow-x-auto rounded-2xl border lg:block">
						<table className="w-full text-sm">
							<thead className="text-muted-foreground border-b">
								<tr>
									{[
										"Document / Service",
										"Type",
										"Client / ENP",
										"Date & Time",
										"Status",
										"Actions",
									].map(label => (
										<th key={label} className="px-4 py-3 text-left font-medium last:text-right">
											{label}
										</th>
									))}
								</tr>
							</thead>
							<tbody>
								{pageRows.map(row =>
									row.kind === "upload" ? (
										<SelfUploadRow
											key={listedKey(row)}
											upload={row.upload}
											onOpenUpload={openUpload}
											table
										/>
									) : (
										<TransactionRow
											key={listedKey(row)}
											transaction={row}
											viewerId={viewerId}
											onViewDetails={onViewDetails}
											table
										/>
									)
								)}
							</tbody>
						</table>
					</div>
					<ul className="grid gap-3 md:grid-cols-2 lg:hidden">
						{pageRows.map(row => (
							<li key={listedKey(row)}>
								{row.kind === "upload" ? (
									<SelfUploadRow upload={row.upload} onOpenUpload={openUpload} />
								) : (
									<TransactionRow
										transaction={row}
										viewerId={viewerId}
										onViewDetails={onViewDetails}
									/>
								)}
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

/**
 * A document the ENP uploaded for themselves, shown the way the client Transactions list
 * shows an upload: same status pill, assigned notary (or "Waiting for a notary"), and both
 * the title and "View details" open the upload review page.
 */
function SelfUploadRow({
	table = false,
	upload,
	onOpenUpload,
}: {
	table?: boolean
	upload: ClientTransactionRow
	onOpenUpload: (uploadId: string) => void
}) {
	const consultation = upload.kind === "consultation"
	const openDetails = () => {
		if (upload.uploadId) onOpenUpload(upload.uploadId)
	}
	const notaryRole = consultation ? "Lawyer" : "Notary"

	async function copyReference() {
		try {
			await navigator.clipboard.writeText(upload.uploadId ?? upload.id)
			toast.success("Reference ID copied")
		} catch {
			toast.error("Could not copy the reference ID")
		}
	}

	const actions = (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={<Button variant="outline" size="icon" aria-label={`Actions for ${upload.title}`} />}
			>
				<HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem onClick={openDetails}>View details</DropdownMenuItem>
				<DropdownMenuItem onClick={() => void copyReference()}>Copy reference ID</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	)
	const title = (
		<button
			type="button"
			onClick={openDetails}
			className={cn(
				"text-left font-semibold break-words hover:underline",
				upload.status === "cancelled" && "line-through decoration-1 opacity-70"
			)}
		>
			{upload.title}
		</button>
	)
	const date = upload.start ? (
		<div className="whitespace-nowrap">
			{format(upload.start, "MMM d, yyyy")}
			<div className="text-muted-foreground text-xs">{format(upload.start, "h:mm a")}</div>
		</div>
	) : (
		<span className="text-muted-foreground">—</span>
	)
	if (table)
		return (
			<tr className="hover:bg-muted/30 border-b last:border-0" data-self-upload={upload.uploadId}>
				<td className="max-w-xs px-4 py-4">{title}</td>
				<td className="px-4 py-4">{consultation ? "Consultation" : "Notarization"}</td>
				<td className="px-4 py-4">
					{upload.enpName}
					<div className="text-muted-foreground text-xs">{notaryRole} · Your upload</div>
				</td>
				<td className="px-4 py-4">{date}</td>
				<td className="px-4 py-4">
					<StatusPill status={upload.status} />
				</td>
				<td className="px-4 py-4 text-right">{actions}</td>
			</tr>
		)
	return (
		<article className="bg-card space-y-4 rounded-2xl border p-4" data-self-upload={upload.uploadId}>
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					{title}
					<p className="text-muted-foreground text-sm break-words">
						{notaryRole}: {upload.enpName} · Your upload
					</p>
				</div>
				<div className="shrink-0">{actions}</div>
			</div>
			<div className="grid grid-cols-2 gap-3 text-sm">
				<div>{consultation ? "Consultation" : "Notarization"}</div>
				{date}
			</div>
			<div className="border-t pt-3">
				<StatusPill status={upload.status} />
			</div>
		</article>
	)
}

function TransactionRow({
	table = false,
	transaction,
	viewerId,
	onViewDetails,
}: {
	table?: boolean
	transaction: Extract<ListedTransaction, { kind: "appointment" }>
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

	const [receiptOpen, setReceiptOpen] = React.useState(false)
	const [receiptAvailable, setReceiptAvailable] = React.useState(false)
	const actions = (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger
					render={
						<Button variant="outline" size="icon" aria-label={`Actions for ${appointment.title}`} />
					}
				>
					<HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<DropdownMenuItem onClick={openDetails}>View details</DropdownMenuItem>
					{receiptAvailable && (
						<DropdownMenuItem onClick={() => setReceiptOpen(true)}>
							Payment receipt
						</DropdownMenuItem>
					)}
					<DropdownMenuItem onClick={() => void copyReference()}>
						Copy reference ID
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			{appointment.status === "ended" && (
				<AppointmentPaymentReceiptDisclosure
					appointmentId={appointment.id}
					appointmentTitle={appointment.title}
					status={appointment.status}
					isConsultation={consultation}
					billingArrangementFeePhp={appointment.quoteExternalPaidFeePhp}
					presentation="dialog"
					open={receiptOpen}
					onOpenChange={setReceiptOpen}
					onAvailableChange={setReceiptAvailable}
				/>
			)}
		</>
	)
	const title = (
		<button
			type="button"
			onClick={openDetails}
			className={cn(
				"text-left font-semibold break-words hover:underline",
				STATUS_STYLES[status].title
			)}
		>
			{appointment.title}
		</button>
	)
	const date = (
		<div className="whitespace-nowrap">
			{format(start, "MMM d, yyyy")}
			<div className="text-muted-foreground text-xs">{format(start, "h:mm a")}</div>
		</div>
	)
	if (table)
		return (
			<tr className="hover:bg-muted/30 border-b last:border-0">
				<td className="max-w-xs px-4 py-4">{title}</td>
				<td className="px-4 py-4">{consultation ? "Consultation" : "Notarization"}</td>
				<td className="px-4 py-4">
					{counterpart.name}
					<div className="text-muted-foreground text-xs">{counterpart.role}</div>
				</td>
				<td className="px-4 py-4">{date}</td>
				<td className="px-4 py-4">
					<TransactionStatusBadge status={status} />
				</td>
				<td className="px-4 py-4 text-right">{actions}</td>
			</tr>
		)
	return (
		<article className="bg-card space-y-4 rounded-2xl border p-4">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					{title}
					<p className="text-muted-foreground text-sm">
						{counterpart.role}: {counterpart.name}
					</p>
				</div>
				<div className="shrink-0">{actions}</div>
			</div>
			<div className="grid grid-cols-2 gap-3 text-sm">
				<div>{consultation ? "Consultation" : "Notarization"}</div>
				{date}
			</div>
			<div className="border-t pt-3">
				<TransactionStatusBadge status={status} />
			</div>
		</article>
	)
}
