"use client"

import * as React from "react"
import type { Route } from "next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
	Calendar03Icon,
	Cancel01Icon,
	CheckmarkCircle02Icon,
	Clock01Icon,
	CreditCardIcon,
	Download04Icon,
	File01Icon,
	InformationCircleIcon,
	LeftToRightListBulletIcon,
	Message01Icon,
	Note01Icon,
	PencilEdit02Icon,
	Search01Icon,
	StampFreeIcons,
	UserMultiple02Icon,
	Video01Icon,
	ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format } from "date-fns"
import { toast } from "sonner"

import type {
	Appointment,
	AppointmentAttachment,
	DocumentReviewRequest,
	MeetingRecording,
} from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Avatar, AvatarFallback } from "@/core/components/ui/avatar"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"
import { ClientCancelAppointmentButton } from "@/features/appointments/components/client-cancel-appointment-button"
import { PrincipalIenSigningContent } from "@/features/appointments/components/principal-ien-signing-content"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { useCancelDocumentReviewRequestMutation } from "@/features/document-review/api/document-review.hooks"
import { DocumentReviewPagination } from "@/features/document-review/components/document-review-pagination"
import { LandingUploadResumeHandler } from "@/features/document-review/components/landing-upload-resume-handler"
import { clampPage } from "@/features/document-review/lib/document-review-pagination"
import {
	downloadReviewFile,
	openReviewFile,
} from "@/features/document-review/lib/review-file-actions"
import { PrincipalBookNotarizationGuidesMenu } from "@/features/guided-tours/components/principal-book-notarization-guides-menu"
import { RenPrincipalSessionDemo } from "@/features/guided-tours/components/ren-principal-session-demo"

import {
	buildClientTransactionRows,
	clientTransactionsLocation,
	clientTransactionsSearch,
	filterClientTransactionRows,
	type ClientDateFilter,
	type ClientTransactionKind,
	type ClientTransactionRow,
	type ClientTransactionStatus,
	type ClientTransactionsView,
	type ClientTransactionTab,
} from "../lib/client-transaction-rows"
import { BookNotarizationBookingQuotes } from "./book-notarization-booking-quotes"
import { BookNotarizationPageActions } from "./book-notarization-page-actions"
import { FindLawyerDirectory, FindNotaryDirectory } from "./transaction-directories"
import { TransactionsCalendar } from "./transactions-calendar"

const PAGE_SIZE = 8

const TABS: {
	key: ClientTransactionTab
	label: string
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
}[] = [
	{ key: "all", label: "All Transactions", icon: File01Icon },
	{ key: "notarization", label: "Notarizations", icon: PencilEdit02Icon },
	{ key: "consultation", label: "Consultations", icon: Message01Icon },
	{ key: "find-lawyer", label: "Find a Lawyer", icon: UserMultiple02Icon },
	{ key: "find-notary", label: "Find a Notary", icon: StampFreeIcons },
]

const STATUS_FILTERS: { value: ClientTransactionStatus | "all"; label: string }[] = [
	{ value: "all", label: "All Statuses" },
	{ value: "scheduled", label: "Scheduled" },
	{ value: "in_session", label: "In session" },
	{ value: "completed", label: "Completed" },
	{ value: "cancelled", label: "Cancelled" },
	{ value: "pending", label: "Pending" },
	{ value: "quote_sent", label: "Quote sent" },
]

const DATE_FILTERS: { value: ClientDateFilter; label: string }[] = [
	{ value: "all", label: "All Dates" },
	{ value: "upcoming", label: "Upcoming" },
	{ value: "past", label: "Past" },
	{ value: "week", label: "This week" },
	{ value: "month", label: "This month" },
]

const DOCUMENT_TYPES = [
	{ value: "all", label: "All Document Types" },
	{ value: "consultation", label: "Consultation" },
	...Object.entries(NOTARIZATION_TYPE_LABELS).map(([value, label]) => ({ value, label })),
]

const KIND_LABEL: Record<ClientTransactionKind, string> = {
	notarization: "Notarization",
	ren: "REN Session",
	consultation: "Consultation",
}

const KIND_PILL: Record<ClientTransactionKind, string> = {
	notarization: "bg-sky-100 text-sky-700",
	ren: "bg-violet-100 text-violet-700",
	consultation: "bg-cyan-100 text-cyan-800",
}

const STATUS_PILL: Record<
	ClientTransactionStatus,
	{ label: string; className: string; icon: typeof Clock01Icon }
> = {
	scheduled: { label: "Scheduled", className: "bg-amber-100 text-amber-700", icon: Clock01Icon },
	in_session: { label: "In session", className: "bg-sky-100 text-sky-700", icon: Video01Icon },
	completed: {
		label: "Completed",
		className: "bg-emerald-100 text-emerald-700",
		icon: CheckmarkCircle02Icon,
	},
	cancelled: { label: "Cancelled", className: "bg-rose-100 text-rose-600", icon: Cancel01Icon },
	pending: { label: "Pending", className: "bg-slate-100 text-slate-600", icon: Clock01Icon },
	quote_sent: { label: "Quote sent", className: "bg-indigo-100 text-indigo-700", icon: File01Icon },
}

const AVATAR_COLORS = [
	"bg-sky-100 text-sky-700",
	"bg-violet-100 text-violet-700",
	"bg-emerald-100 text-emerald-700",
	"bg-amber-100 text-amber-800",
]

function formatPeso(amount: number): string {
	return `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function initials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	const first = parts[0]?.[0] ?? ""
	const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : ""
	return (first + last).toUpperCase() || "?"
}

function avatarColor(name: string): string {
	let hash = 0
	for (const char of name) hash = (hash + char.charCodeAt(0)) % AVATAR_COLORS.length
	return AVATAR_COLORS[hash] ?? AVATAR_COLORS[0]!
}

export function ClientTransactionsContent({
	appointments,
	uploads,
	loading,
	pendingPrincipalCount,
	viewerId,
	onViewDetails,
}: {
	appointments: Appointment[]
	uploads: DocumentReviewRequest[]
	loading: boolean
	pendingPrincipalCount: number
	viewerId: string | undefined
	onViewDetails: (appointment: Appointment) => void
}) {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const location = clientTransactionsLocation(new URLSearchParams(searchParams.toString()))
	const [search, setSearch] = React.useState("")
	const deferredSearch = React.useDeferredValue(search)
	const [status, setStatus] = React.useState<ClientTransactionStatus | "all">("all")
	const [date, setDate] = React.useState<ClientDateFilter>("all")
	const [documentType, setDocumentType] = React.useState("all")
	const [page, setPage] = React.useState(1)
	const [notesRow, setNotesRow] = React.useState<ClientTransactionRow | null>(null)
	const [policyOpen, setPolicyOpen] = React.useState(false)

	const rows = React.useMemo(
		() => buildClientTransactionRows(appointments, uploads),
		[appointments, uploads]
	)
	const filtered = React.useMemo(
		() =>
			filterClientTransactionRows(rows, {
				tab: location.tab,
				status,
				date,
				documentType,
				query: deferredSearch,
				now: new Date(),
			}),
		[date, deferredSearch, documentType, location.tab, rows, status]
	)

	React.useEffect(() => {
		setPage(1)
	}, [location.tab, status, date, documentType, deferredSearch])

	function navigate(next: { tab?: ClientTransactionTab; view?: ClientTransactionsView }) {
		const qs = clientTransactionsSearch({
			tab: next.tab ?? location.tab,
			view: next.view ?? location.view,
		})
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
	}

	function openRow(row: ClientTransactionRow) {
		if (row.appointment) {
			onViewDetails(row.appointment)
			return
		}
		if (row.uploadId) {
			router.push(`/upload-document/${row.uploadId}?from=transactions` as Route)
		}
	}

	const currentPage = clampPage(page, filtered.length, PAGE_SIZE)
	const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
	const calendarAppointments = filtered
		.map(row => row.appointment)
		.filter((appointment): appointment is Appointment => appointment !== null)

	const uploadButtonClass = "h-11 rounded-xl px-5 shadow-sm"
	const renButtonClass = "h-11 rounded-xl bg-violet-600 px-5 text-white hover:bg-violet-700"
	const startButtonClass = "h-11 w-full rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"

	return (
		<div className="space-y-5">
			<LandingUploadResumeHandler />
			<BookNotarizationBookingQuotes />

			<div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
				<div className="space-y-1">
					<h1 className="text-foreground text-3xl font-bold tracking-tight">Transactions</h1>
					<p className="text-muted-foreground max-w-2xl text-sm">
						View and manage your notarizations, REN sessions, consultations, and documents — all in
						one place.
					</p>
				</div>
				<div className="flex shrink-0 items-center gap-2">
					<PrincipalBookNotarizationGuidesMenu />
					<BookNotarizationPageActions label="Upload Document" className={uploadButtonClass} />
				</div>
			</div>

			<div className="grid gap-4 lg:grid-cols-2">
				<PolicyCard
					tone="info"
					icon={CreditCardIcon}
					title="Payment is required to schedule a notarization."
					body={
						<>
							A payment must be made before your appointment is confirmed. Fees are{" "}
							<strong>non-refundable</strong>, but can be{" "}
							<strong>used for another notarization transaction</strong> if you need to reschedule
							or cancel.
						</>
					}
				/>
				<PolicyCard
					tone="warning"
					icon={Calendar03Icon}
					title="Cancellation Policy"
					body={
						<>
							You may cancel a scheduled notarization{" "}
							<strong className="text-orange-600 dark:text-orange-300">
								at least 4 hours before your appointment
							</strong>
							.
							Cancellations made less than 4 hours before the schedule are not allowed. Your payment
							will not be refunded, but it can be used for another notarization transaction.
						</>
					}
				/>
			</div>

			<div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
				<div role="tablist" aria-label="Transactions" className="flex flex-wrap gap-2">
					{TABS.map(tab => {
						const selected = location.tab === tab.key
						return (
							<button
								key={tab.key}
								type="button"
								role="tab"
								aria-selected={selected}
								onClick={() => navigate({ tab: tab.key })}
								className={cn(
									"inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors",
									selected
										? "bg-primary text-primary-foreground shadow-sm"
										: "border-border bg-card text-foreground hover:bg-muted border"
								)}
							>
								<HugeiconsIcon icon={tab.icon} className="size-4" aria-hidden />
								{tab.label}
							</button>
						)
					})}
				</div>
				{location.tab === "find-lawyer" || location.tab === "find-notary" ? null : (
				<label className="border-border relative block min-w-0 xl:w-80">
					<span className="sr-only">Search transactions</span>
					<input
						type="search"
						value={search}
						onChange={event => setSearch(event.target.value)}
						placeholder="Search by document name, ENP, date, or reference..."
						className="border-border bg-card text-foreground placeholder:text-muted-foreground h-11 w-full rounded-xl border pr-3 pl-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-sky-200 dark:focus-visible:ring-sky-800"
					/>
					<HugeiconsIcon
						icon={Search01Icon}
						className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
						aria-hidden
					/>
				</label>
				)}
			</div>

			{location.tab === "find-lawyer" ? (
				<FindLawyerDirectory />
			) : location.tab === "find-notary" ? (
				<FindNotaryDirectory />
			) : (
			<>
			<div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
				<div className="flex flex-wrap gap-2">
					<FilterSelect
						label="Status"
						value={status}
						options={STATUS_FILTERS}
						onChange={value => setStatus(value as ClientTransactionStatus | "all")}
					/>
					<FilterSelect
						label="Date"
						value={date}
						options={DATE_FILTERS}
						onChange={value => setDate(value as ClientDateFilter)}
					/>
					<FilterSelect
						label="Document type"
						value={documentType}
						options={DOCUMENT_TYPES}
						onChange={setDocumentType}
					/>
				</div>
				<div
					role="group"
					aria-label="View"
					className="border-border bg-card inline-flex rounded-xl border p-1"
				>
					<ViewToggle
						selected={location.view === "list"}
						icon={LeftToRightListBulletIcon}
						label="List View"
						onClick={() => navigate({ view: "list" })}
					/>
					<ViewToggle
						selected={location.view === "calendar"}
						icon={Calendar03Icon}
						label="Calendar View"
						onClick={() => navigate({ view: "calendar" })}
					/>
				</div>
			</div>

			{pendingPrincipalCount > 0 && location.view !== "signing" ? (
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-sky-50 px-4 py-3 text-sm text-sky-950 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-50">
					<p>
						You have {pendingPrincipalCount} document{pendingPrincipalCount === 1 ? "" : "s"}{" "}
						waiting for your signature.
					</p>
					<Button type="button" size="sm" onClick={() => navigate({ view: "signing" })}>
						Review and sign
					</Button>
				</div>
			) : null}

			{location.view === "signing" ? (
				<div className="space-y-4">
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onClick={() => navigate({ view: "list" })}
					>
						Back to transactions
					</Button>
					<PrincipalIenSigningContent />
				</div>
			) : location.view === "calendar" ? (
				<TransactionsCalendar
					appointments={calendarAppointments}
					loading={loading}
					viewerId={viewerId}
					onViewDetails={onViewDetails}
				/>
			) : (
				<TransactionsTable
					rows={pageRows}
					total={filtered.length}
					loading={loading}
					page={currentPage}
					onPageChange={setPage}
					onOpen={openRow}
					onNotes={setNotesRow}
					hasFilters={Boolean(
						deferredSearch.trim() || status !== "all" || date !== "all" || documentType !== "all"
					)}
				/>
			)}
			</>
			)}

			<section className="flex flex-col gap-3 rounded-2xl border border-sky-100 bg-sky-50/70 px-5 py-4 text-sky-950 sm:flex-row sm:items-center sm:justify-between dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-50">
				<div className="flex gap-3">
					<span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-600 dark:bg-sky-900 dark:text-sky-300">
						<HugeiconsIcon icon={InformationCircleIcon} className="size-5" aria-hidden />
					</span>
					<div className="space-y-1 text-sm">
						<p className="font-semibold">Need to cancel or reschedule?</p>
						<p className="max-w-3xl text-sky-900/80 dark:text-sky-100/80">
							You can cancel a scheduled notarization at least 4 hours before your appointment. If
							you need to reschedule, please cancel the booking and create a new schedule. Your
							payment will not be refunded, but it can be used for another notarization transaction.
						</p>
					</div>
				</div>
				<Button
					type="button"
					variant="outline"
					className="h-10 shrink-0 rounded-xl bg-white text-sky-950 hover:bg-sky-100 dark:bg-sky-900 dark:text-sky-50 dark:hover:bg-sky-800"
					onClick={() => setPolicyOpen(true)}
				>
					Learn More
				</Button>
			</section>

			<div className="grid gap-4 lg:grid-cols-2">
				<section className="rounded-2xl border border-emerald-100 bg-emerald-50/80 p-5 dark:border-emerald-900 dark:bg-emerald-950/40">
					<div className="mb-4 flex gap-3">
						<span className="flex size-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-900 dark:text-emerald-300">
							<HugeiconsIcon icon={File01Icon} className="size-6" aria-hidden />
						</span>
						<div>
							<h2 className="text-lg font-semibold text-emerald-950 dark:text-emerald-50">
								Start a New Notarization
							</h2>
							<p className="text-sm text-emerald-800/80 dark:text-emerald-200/80">
								Upload your document and schedule a session with an ENP.
							</p>
						</div>
					</div>
					<BookNotarizationPageActions
						label="Upload Document"
						listenForInvite={false}
						tourAnchor={false}
						block
						className={startButtonClass}
					/>
				</section>
				<section className="rounded-2xl border border-violet-100 bg-violet-50/80 p-5 dark:border-violet-900 dark:bg-violet-950/40">
					<div className="mb-4 flex gap-3">
						<span className="flex size-11 items-center justify-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-900 dark:text-violet-300">
							<HugeiconsIcon icon={Video01Icon} className="size-6" aria-hidden />
						</span>
						<div>
							<h2 className="text-lg font-semibold text-violet-950 dark:text-violet-50">
								Book a REN Session
							</h2>
							<p className="text-sm text-violet-800/80 dark:text-violet-200/80">
								Have your document notarized online through a secure video session.
							</p>
						</div>
					</div>
					<BookNotarizationPageActions
						label="Schedule REN Session"
						icon={Calendar03Icon}
						lockNotarizationRen
						listenForInvite={false}
						tourAnchor={false}
						block
						className={renButtonClass}
					/>
				</section>
			</div>

			<RenPrincipalSessionDemo />

			<Dialog open={notesRow !== null} onOpenChange={open => !open && setNotesRow(null)}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Consultation notes</DialogTitle>
						<DialogDescription>{notesRow?.title}</DialogDescription>
					</DialogHeader>
					<p className="text-sm whitespace-pre-wrap">
						{notesRow?.notes ?? "No consultation notes were saved for this session."}
					</p>
				</DialogContent>
			</Dialog>

			<Dialog open={policyOpen} onOpenChange={setPolicyOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Cancellation policy</DialogTitle>
						<DialogDescription>
							How cancelling and rescheduling a notarization works.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-3 text-sm">
						<p>
							You may cancel a scheduled notarization at least 4 hours before your appointment.
							Cancellations made less than 4 hours before the schedule are not allowed.
						</p>
						<p>
							Fees are non-refundable. A payment that is released after a cancellation can be used
							for another notarization transaction. To move a session, cancel this booking and
							create a new schedule.
						</p>
					</div>
				</DialogContent>
			</Dialog>
		</div>
	)
}

function PolicyCard({
	tone,
	icon,
	title,
	body,
}: {
	tone: "info" | "warning"
	icon: typeof CreditCardIcon
	title: string
	body: React.ReactNode
}) {
	const warning = tone === "warning"
	return (
		<section
			className={cn(
				"flex gap-3 rounded-2xl border p-4",
				warning
					? "border-amber-100 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-50"
					: "border-sky-100 bg-sky-50 text-sky-950 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-50"
			)}
		>
			<span
				className={cn(
					"flex size-10 shrink-0 items-center justify-center rounded-full",
					warning
						? "bg-amber-100 text-orange-500 dark:bg-amber-900 dark:text-orange-300"
						: "bg-sky-100 text-sky-600 dark:bg-sky-900 dark:text-sky-300"
				)}
			>
				<HugeiconsIcon icon={icon} className="size-5" aria-hidden />
			</span>
			<div className="space-y-1 text-sm">
				<p className={cn("font-semibold", warning && "text-orange-600 dark:text-orange-300")}>
					{title}
				</p>
				<p
					className={cn(
						"leading-relaxed",
						warning
							? "text-amber-900/80 dark:text-amber-100/80"
							: "text-sky-900/80 dark:text-sky-100/80"
					)}
				>
					{body}
				</p>
			</div>
		</section>
	)
}

function FilterSelect({
	label,
	value,
	options,
	onChange,
}: {
	label: string
	value: string
	options: { value: string; label: string }[]
	onChange: (value: string) => void
}) {
	const selected = options.find(option => option.value === value)?.label ?? label
	return (
		<Select value={value} onValueChange={next => onChange(next ?? value)}>
			<SelectTrigger aria-label={label} className="bg-card h-10 w-auto min-w-36 rounded-xl">
				<SelectValue>{selected}</SelectValue>
			</SelectTrigger>
			<SelectContent>
				{options.map(option => (
					<SelectItem key={option.value} value={option.value}>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
}

function ViewToggle({
	selected,
	icon,
	label,
	onClick,
}: {
	selected: boolean
	icon: typeof Calendar03Icon
	label: string
	onClick: () => void
}) {
	return (
		<button
			type="button"
			aria-pressed={selected}
			onClick={onClick}
			className={cn(
				"inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium",
				selected ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"
			)}
		>
			<HugeiconsIcon icon={icon} className="size-4" aria-hidden />
			{label}
		</button>
	)
}

function TransactionsTable({
	rows,
	total,
	loading,
	page,
	onPageChange,
	onOpen,
	onNotes,
	hasFilters,
}: {
	rows: ClientTransactionRow[]
	total: number
	loading: boolean
	page: number
	onPageChange: (page: number) => void
	onOpen: (row: ClientTransactionRow) => void
	onNotes: (row: ClientTransactionRow) => void
	hasFilters: boolean
}) {
	if (loading) {
		return (
			<div className="bg-card space-y-3 rounded-2xl border p-4">
				{[0, 1, 2].map(i => (
					<Skeleton key={i} className="h-16 w-full rounded-xl" />
				))}
			</div>
		)
	}

	if (rows.length === 0) {
		return (
			<div className="text-muted-foreground bg-card rounded-2xl border border-dashed p-10 text-center text-sm">
				{hasFilters ? "No transactions match these filters." : "No transactions yet."}
			</div>
		)
	}

	return (
		<div className="space-y-3">
			<ul className="space-y-3 lg:hidden">
				{rows.map(row => (
					<li key={row.id} className="bg-card space-y-3 rounded-2xl border p-4">
						<div className="flex items-start justify-between gap-3">
							<DocumentCell row={row} />
							<StatusPill status={row.status} />
						</div>
						<dl className="grid grid-cols-2 gap-3 text-sm">
							<div>
								<dt className="text-muted-foreground text-xs">Type</dt>
								<dd className="mt-1">
									<KindPill kind={row.kind} />
								</dd>
							</div>
							<div>
								<dt className="text-muted-foreground text-xs">Amount</dt>
								<dd className="mt-1 font-medium tabular-nums">
									{row.amountPhp === null ? "—" : formatPeso(row.amountPhp)}
								</dd>
							</div>
							<div>
								<dt className="text-muted-foreground text-xs">ENP / Lawyer</dt>
								<dd className="mt-1">
									<EnpCell name={row.enpName} />
								</dd>
							</div>
							<div>
								<dt className="text-muted-foreground text-xs">Date & Time</dt>
								<dd className="mt-1">
									<WhenCell start={row.start} />
								</dd>
							</div>
						</dl>
						<TransactionActions
							row={row}
							onOpen={onOpen}
							onNotes={onNotes}
							className="flex-col items-stretch *:w-full"
						/>
					</li>
				))}
			</ul>

			<div className="bg-card hidden overflow-x-auto rounded-2xl border lg:block">
				<table className="w-max min-w-full text-left text-sm">
					<thead>
						<tr className="text-muted-foreground border-b text-xs font-medium">
							<th className="px-4 py-3 font-medium">Document / Service</th>
							<th className="px-3 py-3 font-medium whitespace-nowrap">Type</th>
							<th className="px-3 py-3 font-medium whitespace-nowrap">ENP / Lawyer</th>
							<th className="px-3 py-3 font-medium whitespace-nowrap">Date & Time</th>
							<th className="px-3 py-3 font-medium">Amount</th>
							<th className="px-3 py-3 font-medium">Status</th>
							<th className="px-4 py-3 text-right font-medium">Actions</th>
						</tr>
					</thead>
					<tbody>
						{rows.map(row => (
							<tr key={row.id} className="border-b last:border-b-0">
								<td className="px-4 py-3 align-middle">
									<DocumentCell row={row} />
								</td>
								<td className="px-3 py-3 align-middle whitespace-nowrap">
									<KindPill kind={row.kind} />
								</td>
								<td className="px-3 py-3 align-middle whitespace-nowrap">
									<EnpCell name={row.enpName} />
								</td>
								<td className="px-3 py-3 align-middle whitespace-nowrap">
									<WhenCell start={row.start} />
								</td>
								<td className="px-3 py-3 align-middle font-medium whitespace-nowrap tabular-nums">
									{row.amountPhp === null ? "—" : formatPeso(row.amountPhp)}
								</td>
								<td className="px-3 py-3 align-middle whitespace-nowrap">
									<StatusPill status={row.status} />
								</td>
								<td className="px-4 py-3 align-middle">
									<TransactionActions row={row} onOpen={onOpen} onNotes={onNotes} />
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
			<DocumentReviewPagination
				page={page}
				pageSize={PAGE_SIZE}
				total={total}
				onPageChange={onPageChange}
			/>
		</div>
	)
}

const ACTION_BUTTON = "h-9 shrink-0 justify-center gap-1.5 rounded-lg whitespace-nowrap"

function TransactionActions({
	row,
	onOpen,
	onNotes,
	className,
}: {
	row: ClientTransactionRow
	onOpen: (row: ClientTransactionRow) => void
	onNotes: (row: ClientTransactionRow) => void
	className?: string
}) {
	return (
		<div className={cn("flex flex-nowrap items-center justify-end gap-2", className)}>
			<Button
				type="button"
				variant="outline"
				size="sm"
				className={ACTION_BUTTON}
				onClick={() => onOpen(row)}
			>
				<HugeiconsIcon icon={ViewIcon} className="size-4" aria-hidden />
				View Details
			</Button>
			<RowActions row={row} onNotes={onNotes} />
		</div>
	)
}

function DocumentCell({ row }: { row: ClientTransactionRow }) {
	return (
		<div className="flex min-w-0 items-center gap-3">
			<span
				className={cn(
					"flex size-10 shrink-0 items-center justify-center rounded-xl",
					row.kind === "consultation"
						? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300"
						: row.kind === "ren"
							? "bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-300"
							: row.status === "cancelled"
								? "bg-violet-50 text-violet-500 dark:bg-violet-950 dark:text-violet-300"
								: "bg-rose-50 text-rose-500 dark:bg-rose-950 dark:text-rose-300"
				)}
			>
				<HugeiconsIcon
					icon={row.kind === "consultation" ? Message01Icon : File01Icon}
					className="size-5"
					aria-hidden
				/>
			</span>
			<div className="min-w-0">
				<p className="max-w-56 truncate font-semibold">{row.title}</p>
				<p className="text-muted-foreground text-xs">{row.reference}</p>
			</div>
		</div>
	)
}

function KindPill({ kind }: { kind: ClientTransactionKind }) {
	return (
		<span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-medium", KIND_PILL[kind])}>
			{KIND_LABEL[kind]}
		</span>
	)
}

function EnpCell({ name }: { name: string }) {
	return (
		<div className="flex items-center gap-2">
			<Avatar className="size-8">
				<AvatarFallback className={cn("text-[0.65rem] font-semibold", avatarColor(name))}>
					{initials(name)}
				</AvatarFallback>
			</Avatar>
			<span className="max-w-40 truncate">{name}</span>
		</div>
	)
}

function WhenCell({ start }: { start: Date | null }) {
	if (!start) return <span className="text-muted-foreground">Not scheduled</span>
	return (
		<div className="text-muted-foreground flex items-start gap-2">
			<HugeiconsIcon icon={Calendar03Icon} className="mt-0.5 size-4 shrink-0" aria-hidden />
			<span>
				<span className="text-foreground block">{format(start, "MMM d, yyyy")}</span>
				<span className="text-xs">{format(start, "h:mm a")}</span>
			</span>
		</div>
	)
}

function StatusPill({ status }: { status: ClientTransactionStatus }) {
	const style = STATUS_PILL[status]
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium",
				style.className
			)}
		>
			<HugeiconsIcon icon={style.icon} className="size-3.5" aria-hidden />
			{style.label}
		</span>
	)
}

function RowActions({
	row,
	onNotes,
}: {
	row: ClientTransactionRow
	onNotes: (row: ClientTransactionRow) => void
}) {
	const completed = row.status === "completed"
	return (
		<>
			{row.appointment &&
			(row.status === "scheduled" || row.status === "pending" || row.status === "quote_sent") ? (
				<ClientCancelAppointmentButton appointment={row.appointment} appearance="row" />
			) : null}
			{row.source === "upload" &&
			(row.status === "pending" || row.status === "quote_sent") &&
			row.uploadId ? (
				<CancelUploadButton uploadId={row.uploadId} title={row.title} />
			) : null}
			{completed && row.kind !== "consultation" && row.appointment ? (
				<DownloadNotarizedButton appointmentId={row.appointment.id} title={row.title} />
			) : null}
			{completed && row.kind === "ren" && row.appointment ? (
				<ViewRecordingButton appointmentId={row.appointment.id} />
			) : null}
			{completed && row.kind === "consultation" ? (
				<Button
					type="button"
					variant="outline"
					size="sm"
					className={ACTION_BUTTON}
					onClick={() => onNotes(row)}
				>
					<HugeiconsIcon icon={Note01Icon} className="size-4" aria-hidden />
					Consultation Notes
				</Button>
			) : null}
		</>
	)
}

function DownloadNotarizedButton({
	appointmentId,
	title,
}: {
	appointmentId: string
	title: string
}) {
	const [pending, setPending] = React.useState(false)

	async function download() {
		setPending(true)
		try {
			const files =
				(await // eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
				(orpcClient as any).appointment.listAttachments({
					id: appointmentId,
				})) as AppointmentAttachment[]
			const file =
				files.find(item =>
					/notar/i.test(`${item.documentName ?? ""} ${item.documentType ?? ""}`)
				) ?? files[0]
			if (!file) {
				toast.error("The notarized document is not ready yet.")
				return
			}
			await downloadReviewFile(file.fileObjectId, file.documentName ?? title)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not download the notarized document"))
		} finally {
			setPending(false)
		}
	}

	return (
		<Button
			type="button"
			size="sm"
			className={cn(ACTION_BUTTON, "bg-sky-600 text-white hover:bg-sky-700")}
			disabled={pending}
			onClick={() => void download()}
		>
			<HugeiconsIcon icon={Download04Icon} className="size-4" aria-hidden />
			{pending ? "Downloading…" : "Download Notarized Document"}
		</Button>
	)
}

function ViewRecordingButton({ appointmentId }: { appointmentId: string }) {
	const [pending, setPending] = React.useState(false)

	async function open() {
		setPending(true)
		try {
			const recordings =
				(await // eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
				(orpcClient as any).appointment.listMeetingRecordings({
					id: appointmentId,
				})) as MeetingRecording[]
			const recording = recordings[0]
			if (!recording) {
				toast.error("No recording is available for this session.")
				return
			}
			await openReviewFile(recording.fileObjectId)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not open the recording"))
		} finally {
			setPending(false)
		}
	}

	return (
		<Button
			type="button"
			size="sm"
			className={cn(ACTION_BUTTON, "bg-sky-600 text-white hover:bg-sky-700")}
			disabled={pending}
			onClick={() => void open()}
		>
			<HugeiconsIcon icon={Video01Icon} className="size-4" aria-hidden />
			{pending ? "Opening…" : "View Recording"}
		</Button>
	)
}

function CancelUploadButton({ uploadId, title }: { uploadId: string; title: string }) {
	const [open, setOpen] = React.useState(false)
	const cancel = useCancelDocumentReviewRequestMutation()

	async function confirm() {
		try {
			await cancel.mutateAsync(uploadId)
			toast.success("Upload cancelled")
			setOpen(false)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not cancel this upload"))
		}
	}

	return (
		<>
			<Button
				type="button"
				size="sm"
				variant="outline"
				className={cn(
					ACTION_BUTTON,
					"border-red-200 bg-card text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
				)}
				onClick={() => setOpen(true)}
			>
				<HugeiconsIcon icon={Cancel01Icon} className="size-4" aria-hidden />
				Cancel
			</Button>
			<AlertDialog open={open} onOpenChange={setOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Cancel this upload?</AlertDialogTitle>
						<AlertDialogDescription>
							{title} will be withdrawn. You can upload it again if you still need it notarized.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={cancel.isPending}>Keep it</AlertDialogCancel>
						<AlertDialogAction disabled={cancel.isPending} onClick={() => void confirm()}>
							{cancel.isPending ? "Cancelling…" : "Cancel upload"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}
