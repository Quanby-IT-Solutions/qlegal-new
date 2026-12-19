"use client"

import * as React from "react"
import type { Route } from "next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
	ArrowDown01Icon,
	ArrowLeft01Icon,
	Calendar03Icon,
	Cancel01Icon,
	Certificate01Icon,
	CreditCardIcon,
	File01Icon,
	InformationCircleIcon,
	LeftToRightListBulletIcon,
	Message01Icon,
	MoreVerticalIcon,
	Note01Icon,
	PencilEdit02Icon,
	Search01Icon,
	StampFreeIcons,
	Upload04Icon,
	UserMultiple02Icon,
	Video01Icon,
	ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format } from "date-fns"
import { toast } from "sonner"

import {
	signerUsesIenSigningPath,
	type Appointment,
	type DocumentReviewRequest,
	type MeetingRecording,
} from "@repo/contracts"

import {
	flatCardBodyClass,
	flatCardButtonClass,
	flatCardClass,
	FlatCardIcon,
	flatCardTitleClass,
} from "@/core/components/flat-accent-card"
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
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	surfaceMark,
	surfaceSolid,
	surfaceText,
	type SurfaceTone,
} from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"
import { AppointmentPaymentReceiptDisclosure } from "@/features/appointments/components/appointment-payment-receipt-disclosure"
import { ClientCancelAppointmentButton } from "@/features/appointments/components/client-cancel-appointment-button"
import { useGuestInviteSigningStates } from "@/features/appointments/components/ien-guest-session-status-card"
import { PrincipalIenSigningContent } from "@/features/appointments/components/principal-ien-signing-content"
import { canClientCancelAppointment } from "@/features/appointments/lib/can-client-cancel-appointment"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { viewerIsIenGuestInvitee } from "@/features/appointments/lib/meeting-access"
import { useBookingClientSessionEntry } from "@/features/appointments/lib/use-booking-client-session-entry"
import { useCancelDocumentReviewRequestMutation } from "@/features/document-review/api/document-review.hooks"
import { DocumentReviewPagination } from "@/features/document-review/components/document-review-pagination"
import { LandingUploadResumeHandler } from "@/features/document-review/components/landing-upload-resume-handler"
import {
	PublicPoolCancelDialog,
	type PublicPoolCancelAction,
} from "@/features/document-review/components/public-pool-cancel-dialog"
import { clampPage } from "@/features/document-review/lib/document-review-pagination"
import { openReviewFile } from "@/features/document-review/lib/review-file-actions"
import type { SessionModeTab } from "@/features/document-review/lib/review-session-mode-tabs"
import { PrincipalBookNotarizationGuidesMenu } from "@/features/guided-tours/components/principal-book-notarization-guides-menu"
import { RenPrincipalSessionDemo } from "@/features/guided-tours/components/ren-principal-session-demo"
import { useAllMeetingRecordingsQuery } from "@/features/recordings/api/recordings.hooks"

import {
	buildClientTransactionRows,
	clientTransactionsLocation,
	clientTransactionsSearch,
	clientTransactionTypeLabel,
	filterClientTransactionRows,
	guestInviteJoinHref,
	type ClientDateFilter,
	type ClientTransactionKind,
	type ClientTransactionRow,
	type ClientTransactionStatus,
	type ClientTransactionsView,
	type ClientTransactionTab,
} from "../lib/client-transaction-rows"
import { sessionRecordingAction } from "../lib/session-recording-action"
import { notarizationCompleteByAppointment } from "../lib/transaction-calendar"
import { ACTION_HINTS, ActionHint, ActionHintLabel } from "./action-hint"
import { BookNotarizationBookingQuotes } from "./book-notarization-booking-quotes"
import {
	BookNotarizationPageActions,
	type BookNotarizationPageActionsHandle,
} from "./book-notarization-page-actions"
import { StatusPill } from "./client-status-pill"
import { FindLawyerDirectory, FindNotaryDirectory } from "./transaction-directories"
import { TransactionsCalendar } from "./transactions-calendar"
import { TransactionActionTile } from "./transactions-mobile"

const PAGE_SIZE = 8

const PAYMENT_POLICY_BODY = (
	<>
		Full payment is required before your notarization or consultation can be scheduled or confirmed.
		For approved Send Bill or Enterprise Account transactions, confirm payment arrangements with
		your ENP or company representative before the session.
	</>
)

const CANCELLATION_POLICY_BODY = (
	<>
		Paid platform fees, applicable eDST, and notarial service fees are non-refundable. You may
		reschedule or apply your service payment to another booking with the same ENP. Review your
		ENP&apos;s Payment Instructions &amp; Policy in Review Quote.
	</>
)

type TabOption = {
	key: ClientTransactionTab
	label: string
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
}

/** Filters over the list below. These are the only real tabs on this page. */
const RECORD_TABS: TabOption[] = [
	{ key: "all", label: "All Transactions", icon: File01Icon },
	{ key: "notarization", label: "Notarizations", icon: PencilEdit02Icon },
	{ key: "consultation", label: "Consultations", icon: Message01Icon },
]

/**
 * Not filters — each replaces the page body with a booking directory.
 *
 * Named for the service rather than the person because the consultation directory lists
 * lawyers *and* ENPs (`KIND_OPTIONS` in consultation-directory-content), and in this product
 * "lawyer" means an ENP-track account that cannot notarize yet. "Find a Lawyer" therefore read
 * as excluding the ENPs it actually shows. The keys are the URL vocabulary and do not move.
 */
const DIRECTORY_ACTIONS: TabOption[] = [
	{ key: "find-notary", label: "Choose a notary", icon: StampFreeIcons },
	{ key: "find-lawyer", label: "Book a consultation", icon: UserMultiple02Icon },
]

const STATUS_FILTERS: { value: ClientTransactionStatus | "all"; label: string }[] = [
	{ value: "all", label: "All Statuses" },
	{ value: "scheduled", label: "Scheduled" },
	{ value: "rescheduled", label: "Rescheduled" },
	{ value: "in_session", label: "In session" },
	{ value: "completed", label: "Completed" },
	{ value: "incomplete", label: "Session ended" },
	{ value: "cancelled", label: "Cancelled" },
	{ value: "pending", label: "For Review" },
	{ value: "quote_sent", label: "Quote sent" },
	{ value: "ctc_received", label: "CTC · Received" },
	{ value: "ctc_under_review", label: "CTC · Under Review" },
	{ value: "ctc_awaiting_payment", label: "CTC · Approved (Awaiting Payment)" },
	{ value: "ctc_denied", label: "CTC · Denied" },
	{ value: "ctc_paid_ready", label: "CTC · Paid / Ready for Certification" },
	{ value: "ctc_released", label: "CTC · Certified / Released" },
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

/** The same three words the Type column shows, so the filter and the column teach each other. */
const MODE_FILTERS: { value: SessionModeTab; label: string }[] = [
	{ value: "all", label: "All Modes" },
	{ value: "remote", label: "REN" },
	{ value: "in_person", label: "IEN" },
	{ value: "hybrid", label: "Hybrid" },
]

/**
 * Hue says which service; the label says which mode.
 *
 * `ren` and `consultation` used to share one tone, which is why the column read as a single
 * colour. They are now the two sides of the split that matters here — a notarization (either
 * mode) against a consultation. REN / IEN / Hybrid is told apart by the words in
 * [clientTransactionTypeLabel] alone, not by a third tint neither brand palette has: this
 * column already overflows its table, so the mode does not get to spend width on an icon too.
 */
const KIND_TONE: Record<ClientTransactionKind, SurfaceTone> = {
	notarization: "navy",
	ren: "navy",
	consultation: "teal",
}

function formatPeso(amount: number): string {
	return `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function initials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	const first = parts[0]?.[0] ?? ""
	const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : ""
	return (first + last).toUpperCase() || "?"
}

function avatarColor(): string {
	// The same off-brand navy the pills used to be hard-coded to; it follows the brand now too.
	return surfaceSolid.navy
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
	const [sessionMode, setSessionMode] = React.useState<SessionModeTab>("all")
	const [page, setPage] = React.useState(1)
	const [notesRow, setNotesRow] = React.useState<ClientTransactionRow | null>(null)
	const [policyOpen, setPolicyOpen] = React.useState(false)
	const [filtersOpen, setFiltersOpen] = React.useState(false)
	const uploadActionRef = React.useRef<BookNotarizationPageActionsHandle>(null)
	/** Below 768px the policies fold into one row and the actions sit above the tabs. */
	const isMobile = useIsMobile()

	const rows = React.useMemo(
		() => buildClientTransactionRows(appointments, uploads),
		[appointments, uploads]
	)
	/**
	 * Every consultation is remote, so the Mode control is inert on that tab and is hidden.
	 * The same boolean neutralises the filter: left applied while hidden, a stale "IEN" would
	 * empty the Consultations list with no visible control to explain why.
	 */
	const modeFilterApplies = location.tab !== "consultation"
	/** Book a Consultation is a focused directory view: no booking or upload actions on top. */
	const hideHeaderActions = location.tab === "find-lawyer"
	const appliedSessionMode: SessionModeTab = modeFilterApplies ? sessionMode : "all"
	const filtered = React.useMemo(
		() =>
			filterClientTransactionRows(rows, {
				tab: location.tab,
				status,
				date,
				documentType,
				sessionMode: appliedSessionMode,
				query: deferredSearch,
				now: new Date(),
			}),
		[appliedSessionMode, date, deferredSearch, documentType, location.tab, rows, status]
	)

	React.useEffect(() => {
		setPage(1)
	}, [location.tab, status, date, documentType, appliedSessionMode, deferredSearch])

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
	const completeByAppointment = React.useMemo(
		() => notarizationCompleteByAppointment(uploads),
		[uploads]
	)

	const transactionPrimaryColors =
		"bg-[#0047ff] text-white hover:bg-[#003bd6] hover:text-white dark:bg-[#2563eb] dark:hover:bg-[#1d4ed8]"
	const uploadButtonClass = cn(flatCardButtonClass("primary"), transactionPrimaryColors)
	/** Both cards below the list share one full-width action button. */
	const cardActionClass = cn(
		flatCardButtonClass("primary", "mt-4 w-full"),
		transactionPrimaryColors
	)

	return (
		<div className="space-y-5">
			<LandingUploadResumeHandler />
			<BookNotarizationBookingQuotes showUploadQuotes={false} />

			<div className="flex w-full flex-col items-stretch gap-4 xl:flex-row xl:items-start xl:justify-between">
				<div className="flex min-w-0 items-start justify-between gap-3">
					<div className="min-w-0 flex-1 space-y-1">
						<h1 className="text-2xl font-semibold tracking-tight text-[var(--flat-title)]">
							Transactions
						</h1>
						<p className="text-sm text-[var(--flat-muted)]">
							View and manage your notarizations, consultations, and documents — all in one place.
						</p>
					</div>
					<div className="flex shrink-0 items-start gap-2">
						<PrincipalBookNotarizationGuidesMenu />
					</div>
				</div>
				{isMobile ? null : (
					<div className="flex w-full min-w-0 flex-wrap justify-stretch gap-2 sm:justify-end xl:w-auto xl:max-w-full xl:shrink-0">
						{DIRECTORY_ACTIONS.map(action => {
							const open = location.tab === action.key
							return (
								<div
									key={action.key}
									className="min-w-0 flex-1 basis-[12rem] sm:flex-none sm:basis-auto"
								>
									<ActionHint
										hint={
											open
												? "Leave the directory and return to all your transactions."
												: action.key === "find-notary"
													? ACTION_HINTS.bookNotarization
													: ACTION_HINTS.bookConsultation
										}
									>
										<Button
											type="button"
											variant="outline"
											// A destination, not a panel: `aria-current`, never `aria-selected`.
											aria-current={open ? "page" : undefined}
											onClick={() =>
												open
													? router.push("/transactions" as Route)
													: navigate({ tab: action.key })
											}
											// Brand ink and a tinted border, so an action does not read as a
											// fourth grey tab: the split only helps if the eye can see it.
											className={cn(
												"h-11 w-full gap-2 whitespace-nowrap border-[color-mix(in_srgb,var(--brand-navy,#0b2a68)_28%,transparent)] px-4 text-sm sm:w-auto dark:border-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_35%,transparent)]",
												open
													? cn(
															"border-transparent",
															"bg-[var(--brand-navy,#0b2a68)] text-white hover:bg-[color-mix(in_srgb,var(--brand-navy,#0b2a68)_88%,black)] hover:text-white dark:bg-slate-200 dark:text-slate-900"
														)
													: "text-[#0047ff] dark:text-[#60a5fa]"
											)}
										>
											<HugeiconsIcon
												icon={open ? ArrowLeft01Icon : action.icon}
												className="size-4 shrink-0"
												aria-hidden
											/>{" "}
											{open ? "Back to transactions" : action.label}
										</Button>
									</ActionHint>
								</div>
							)
						})}
						{/*
						 * No upload on the Consultations tab: a consultation is booked directly with a
						 * lawyer through "Book a Consultation", never sent to the shared pool the way an
						 * upload is. The component stays mounted either way — it owns the dialog the
						 * lawyer directory hands off to (`upload=1` with a locked professional).
						 */}
						{/* Hidden trigger: the menu below runs this upload host (it also owns lawyer hand-offs). */}
						<BookNotarizationPageActions
							label="Upload a document"
							showButton={false}
							actionRef={uploadActionRef}
						/>
						{hideHeaderActions ? null : (
							<DropdownMenu>
								<div className="min-w-0 flex-1 basis-[12rem] sm:flex-none sm:basis-auto">
									<ActionHint hint="Upload a document for notarization or request a certified true copy.">
										<DropdownMenuTrigger
											render={
												<Button
													type="button"
													className={cn(
														uploadButtonClass,
														"h-11 w-full gap-2 whitespace-nowrap px-4 text-sm sm:w-auto"
													)}
												/>
											}
										>
											<HugeiconsIcon icon={Upload04Icon} className="size-4 shrink-0" aria-hidden />
											Notarize a document
											<HugeiconsIcon
												icon={ArrowDown01Icon}
												className="size-4 shrink-0"
												aria-hidden
											/>
										</DropdownMenuTrigger>
									</ActionHint>
								</div>
								<DropdownMenuContent align="end" className="w-80">
									{location.tab !== "consultation" ? (
										<DropdownMenuItem
											className="items-start py-2"
											onClick={() => uploadActionRef.current?.activate()}
										>
											<HugeiconsIcon icon={Upload04Icon} className="mt-0.5" aria-hidden />
											<ActionHintLabel
												title="Notarize a document"
												hint={ACTION_HINTS.uploadDocument}
											/>
										</DropdownMenuItem>
									) : null}
									<DropdownMenuItem
										className="items-start py-2"
										onClick={() => router.push("/notarial-request" as Route)}
									>
										<HugeiconsIcon icon={Certificate01Icon} className="mt-0.5" aria-hidden />
										<ActionHintLabel title="Certified true copy" hint={ACTION_HINTS.notarialRequest} />
									</DropdownMenuItem>
								</DropdownMenuContent>
							</DropdownMenu>
						)}
					</div>
				)}
			</div>

			{isMobile ? (
				<div className="space-y-2.5">
					{/* Same single upload host as desktop; only one of the two layouts mounts. */}
					<BookNotarizationPageActions
						label="Notarize a document"
						className={cn(uploadButtonClass, "h-12 w-full px-4 text-base font-semibold")}
						block
						showButton={location.tab !== "consultation" && !hideHeaderActions}
					/>
					{hideHeaderActions ? null : (
						<div role="group" aria-label="Book or request" className="grid grid-cols-3 gap-2">
							{DIRECTORY_ACTIONS.map(action => (
								<TransactionActionTile
									key={action.key}
									icon={action.icon}
									label={action.label}
									current={location.tab === action.key}
									onClick={() => navigate({ tab: action.key })}
								/>
							))}
							<TransactionActionTile
								icon={Certificate01Icon}
								label="Certified true copy"
								onClick={() => router.push("/notarial-request" as Route)}
							/>
						</div>
					)}
				</div>
			) : null}

			{location.tab === "find-lawyer" || location.tab === "find-notary" ? (
				<div className="space-y-4">
					{/* The record tabs now live in the Filters modal, so the directories need a way back. */}

					{location.tab === "find-lawyer" ? <FindLawyerDirectory /> : <FindNotaryDirectory />}
				</div>
			) : (
				<>
					{/*
					 * One wrapping row. The Mode filter comes and goes per tab, so the search
					 * flexes into whatever is left instead of holding a fixed width — with four
					 * filters it shrinks or wraps to a full line; with three it stretches to its
					 * cap. The view toggle is pinned right and never shrinks, so its labels
					 * cannot fold into two lines.
					 */}
					<div className="flex flex-wrap items-center gap-2">
						<Button
							type="button"
							variant="outline"
							className="h-11 gap-2"
							onClick={() => setFiltersOpen(true)}
							aria-haspopup="dialog"
						>
							<svg
								className="size-4"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.5"
								aria-hidden="true"
							>
								<path d="M4 7h16M7 12h10M10 17h4" strokeLinecap="round" />
							</svg>
							Filters
							{[
								status !== "all",
								date !== "all",
								documentType !== "all",
								appliedSessionMode !== "all",
							].filter(Boolean).length > 0 && (
								<span className="bg-primary text-primary-foreground flex size-5 items-center justify-center rounded-full text-xs">
									{
										[
											status !== "all",
											date !== "all",
											documentType !== "all",
											appliedSessionMode !== "all",
										].filter(Boolean).length
									}
								</span>
							)}
						</Button>
						<Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
							<DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
								<DialogHeader>
									<DialogTitle>Filter transactions</DialogTitle>
									<DialogDescription>
										Choose filters to narrow your transactions. Changes apply immediately.
									</DialogDescription>
								</DialogHeader>
								<div className="space-y-2">
									<p className="text-sm font-medium">Show</p>
									<div
										role="tablist"
										aria-label="Transactions"
										className="grid w-full min-w-0 grid-cols-1 gap-1.5 sm:grid-cols-3"
									>
										{RECORD_TABS.map(tab => {
											const selected = location.tab === tab.key
											return (
												<button
													key={tab.key}
													type="button"
													role="tab"
													aria-selected={selected}
													onClick={() => navigate({ tab: tab.key })}
													className={cn(
														"inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors sm:px-2 sm:text-xs",
														selected
															? cn(transactionPrimaryColors, "border border-transparent shadow-sm")
															: cn(
																	"border-border bg-card text-foreground border",
																	"hover:bg-[color-mix(in_srgb,var(--brand-navy,#0b2a68)_6%,transparent)] dark:hover:bg-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_12%,transparent)]"
																)
													)}
												>
													<HugeiconsIcon
														icon={tab.icon}
														className="size-4 shrink-0 sm:size-3.5"
														aria-hidden
													/>
													{tab.label}
												</button>
											)
										})}
									</div>
								</div>
								<div className="space-y-2 lg:hidden">
									<p className="text-sm font-medium">View</p>
									<div
										role="group"
										aria-label="View"
										className="border-border bg-card grid grid-cols-2 rounded-xl border p-1 [&_button]:h-11 [&_button]:justify-center [&_button]:px-2"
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
								<div className="grid gap-4 sm:grid-cols-2 [&_button]:w-full [&_button]:min-w-0">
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
									{modeFilterApplies ? (
										<FilterSelect
											label="Mode"
											value={sessionMode}
											options={MODE_FILTERS}
											onChange={value => setSessionMode(value as SessionModeTab)}
										/>
									) : null}
								</div>
								<div className="flex items-center justify-between gap-3 border-t pt-4">
									<Button
										type="button"
										variant="outline"
										onClick={() => {
											setStatus("all")
											setDate("all")
											setDocumentType("all")
											setSessionMode("all")
										}}
									>
										Reset filters
									</Button>
									<Button type="button" onClick={() => setFiltersOpen(false)}>
										Done
									</Button>
								</div>
							</DialogContent>
						</Dialog>
						<label className="relative min-w-0 grow basis-52">
							<span className="sr-only">Search transactions</span>
							<input
								type="search"
								value={search}
								onChange={event => setSearch(event.target.value)}
								placeholder="Search by document name, ENP, date, or reference..."
								className="border-border bg-card text-foreground placeholder:text-muted-foreground h-10 w-full rounded-xl border pr-3 pl-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--brand-navy,#0b2a68)_30%,transparent)] dark:focus-visible:ring-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_40%,transparent)]"
							/>
							<HugeiconsIcon
								icon={Search01Icon}
								className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
								aria-hidden
							/>
						</label>
						<div
							role="group"
							aria-label="View"
							className="border-border bg-card ml-auto hidden shrink-0 rounded-xl border p-1 lg:inline-flex"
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
						<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[color-mix(in_srgb,var(--brand-red,#d71920)_25%,transparent)] bg-[color-mix(in_srgb,var(--brand-red,#d71920)_5%,transparent)] px-4 py-3 text-sm dark:bg-[color-mix(in_srgb,var(--brand-red,#d71920)_14%,transparent)]">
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
							notarizationCompleteByAppointment={completeByAppointment}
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
								deferredSearch.trim() ||
								status !== "all" ||
								date !== "all" ||
								documentType !== "all" ||
								appliedSessionMode !== "all"
							)}
						/>
					)}
				</>
			)}

			<section
				className={cn(flatCardClass, "space-y-4 p-4 sm:p-5")}
				aria-labelledby="cancellation-notice-heading"
			>
				<div className="flex items-center gap-3">
					<FlatCardIcon icon={InformationCircleIcon} tone="teal" />
					<h2
						id="cancellation-notice-heading"
						className="text-base leading-snug font-semibold text-[var(--flat-title)]"
					>
						Need to cancel or reschedule?
					</h2>
				</div>
				<div className="space-y-2 text-sm leading-relaxed text-[var(--flat-muted)]">
					<p>
						The platform fee and Electronic Documentary Stamp Tax (EDST) are non-refundable. Any
						refund of the notarial act fee is between you and the ENP or lawyer. The platform does
						not decide or issue that refund.
					</p>
					<p>
						After payment, a client reschedule costs{" "}
						<span className="font-medium text-[var(--flat-title)]">1 Qredit (PHP 50)</span>. Your
						ENP or lawyer is not charged.
					</p>
				</div>
				<div className="flex justify-end border-t pt-3">
					<Button
						type="button"
						variant="outline"
						className={flatCardButtonClass("outline", "h-11 px-4 text-sm")}
						onClick={() => setPolicyOpen(true)}
					>
						Learn more
					</Button>
				</div>
			</section>

			<div className="grid gap-4 lg:grid-cols-2">
				<section className={cn(flatCardClass, "p-4 sm:px-[22px] sm:py-5")}>
					<div className="flex gap-3.5">
						<FlatCardIcon icon={File01Icon} tone="navy" />
						<div className="min-w-0">
							<h2 className={flatCardTitleClass}>Start a New Notarization</h2>
							<p className={cn(flatCardBodyClass, "mt-1")}>
								Upload your document and schedule a session with an ENP.
							</p>
						</div>
					</div>
					<BookNotarizationPageActions
						label="Upload a document"
						listenForInvite={false}
						tourAnchor={false}
						block
						className={cardActionClass}
					/>
				</section>
				<section className={cn(flatCardClass, "p-4 sm:px-[22px] sm:py-5")}>
					<div className="flex gap-3.5">
						<FlatCardIcon icon={StampFreeIcons} tone="teal" />
						<div className="min-w-0">
							<h2 className={flatCardTitleClass}>Choose a Notary</h2>
							<p className={cn(flatCardBodyClass, "mt-1")}>
								Browse Supreme Court-commissioned ENPs and book the notary you choose.
							</p>
						</div>
					</div>
					<Button
						type="button"
						className={cardActionClass}
						onClick={() => {
							navigate({ tab: "find-notary" })
							// This card sits under the whole list; `navigate` keeps the scroll position,
							// so without this the directory it opens is off-screen above.
							window.scrollTo({ top: 0, behavior: "smooth" })
						}}
					>
						<HugeiconsIcon icon={StampFreeIcons} className="size-4" aria-hidden />
						Browse Notaries
					</Button>
				</section>
			</div>

			<div id="transaction-policy-cards" className="grid gap-4 lg:grid-cols-2">
				<PolicyCard
					icon={CreditCardIcon}
					tone="navy"
					title="Payment Policy"
					body={PAYMENT_POLICY_BODY}
				/>
				<PolicyCard
					icon={Calendar03Icon}
					tone="crimson"
					title="Cancellation Policy"
					body={CANCELLATION_POLICY_BODY}
				/>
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
							Paid platform fees, applicable eDST, and notarial service fees are non-refundable. You
							may reschedule or apply your service payment to another booking with the same ENP.
							Review your ENP&apos;s Payment Instructions &amp; Policy in Review Quote.
						</p>
						<p>
							If the ENP or lawyer cancels the transaction entirely, 1 Qredit (PHP 50) is charged to
							their account, either deducted from their prepaid Qredit balance or added to their monthly invoice, and is non-refundable. After payment, rescheduling costs PHP
							50 and also debits 1 Qredit from the ENP or lawyer. Clients do not hold Qredits.
						</p>
					</div>
				</DialogContent>
			</Dialog>
		</div>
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
				"inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium whitespace-nowrap",
				selected ? surfaceMark.navy : "text-muted-foreground hover:text-foreground"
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
	// One list for both layouts. Rows only read this result; they do not subscribe.
	const recordingsQ = useAllMeetingRecordingsQuery()
	let recordingQuery: "loading" | "error" | "ready" = "ready"
	if (recordingsQ.isPending) recordingQuery = "loading"
	else if (recordingsQ.isError) recordingQuery = "error"
	const recordings = (recordingsQ.data as MeetingRecording[] | undefined) ?? []
	const recordingNow = new Date()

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
			<ul className="grid items-start gap-3 md:grid-cols-2 lg:hidden">
				{rows.map(row => (
					<li key={row.id} className="bg-card min-w-0 space-y-4 rounded-2xl border p-4 shadow-sm">
						<div className="flex items-start justify-between gap-3">
							<div className="min-w-0 flex-1 space-y-2">
								<DocumentCell row={row} />
								<StatusPill status={row.status} />
							</div>
							<TransactionActions
								row={row}
								onOpen={onOpen}
								onNotes={onNotes}
								recordingQuery={recordingQuery}
								recordings={recordings}
								recordingNow={recordingNow}
								className="shrink-0 [&_button]:size-11"
							/>
						</div>
						<dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-t pt-4 text-sm [&_dd]:break-words [&>div]:min-w-0">
							<div>
								<dt className="text-muted-foreground text-xs">Type</dt>
								<dd className="mt-1">
									<TypePill row={row} />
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
									<TypePill row={row} />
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
									<TransactionActions
										row={row}
										onOpen={onOpen}
										onNotes={onNotes}
										recordingQuery={recordingQuery}
										recordings={recordings}
										recordingNow={recordingNow}
									/>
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
				variant="flat"
			/>
		</div>
	)
}

function TransactionActions({
	row,
	onOpen,
	onNotes,
	recordingQuery,
	recordings,
	recordingNow,
	className,
}: {
	row: ClientTransactionRow
	onOpen: (row: ClientTransactionRow) => void
	onNotes: (row: ClientTransactionRow) => void
	recordingQuery: "loading" | "error" | "ready"
	recordings: MeetingRecording[]
	recordingNow: Date
	className?: string
}) {
	const [receiptOpen, setReceiptOpen] = React.useState(false)
	const [receiptAvailable, setReceiptAvailable] = React.useState(false)
	const [cancelAppointmentOpen, setCancelAppointmentOpen] = React.useState(false)
	const [cancelUploadOpen, setCancelUploadOpen] = React.useState(false)
	const [recordingPending, setRecordingPending] = React.useState(false)

	const invitee = row.viewerIsGuestInvitee
	const signingStateList = React.useMemo(
		() => (invitee && row.appointment ? [row.appointment] : []),
		[invitee, row.appointment]
	)
	const signingState = useGuestInviteSigningStates(signingStateList).get(row.appointment?.id ?? "")
	// An in-person signer who already signed has no signing left to open, nor does one the
	// notary has not assigned to a document yet ("waiting").
	const inviteeHasNoIenSigningToOpen =
		Boolean(row.appointment && viewerIsIenGuestInvitee(row.appointment)) &&
		(signingState === "signed" || signingState === "notarized" || signingState === "waiting")
	// The booking client's own Join (live session, or confirmed once the window opens).
	const bookingEntry = useBookingClientSessionEntry(row.appointment, !invitee)
	const joinHref =
		invitee && row.appointment && !inviteeHasNoIenSigningToOpen
			? guestInviteJoinHref(row.appointment)
			: (bookingEntry?.href ?? null)
	const completed = row.status === "completed"
	const sessionClosed = completed || row.status === "incomplete"
	const canCancelAppointment =
		!invitee &&
		Boolean(row.appointment) &&
		(row.status === "scheduled" || row.status === "pending" || row.status === "quote_sent") &&
		canClientCancelAppointment(row.appointment!.status)
	const canCancelUpload =
		!invitee &&
		row.source === "upload" &&
		(row.status === "pending" || row.status === "quote_sent") &&
		Boolean(row.uploadId)
	const recordingAction =
		!invitee && sessionClosed && row.kind === "ren" && row.appointment
			? sessionRecordingAction({
					query: recordingQuery,
					recordings,
					appointmentId: row.appointment.id,
					now: recordingNow,
				})
			: null
	const canViewRecording = recordingAction?.kind === "play"
	const canOpenNotes = !invitee && completed && row.kind === "consultation"
	const showReceiptSlot = !invitee && sessionClosed && Boolean(row.appointment)

	async function openRecording() {
		if (!recordingAction || recordingAction.kind !== "play") return
		setRecordingPending(true)
		try {
			await openReviewFile(recordingAction.fileObjectId)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not open the recording"))
		} finally {
			setRecordingPending(false)
		}
	}

	const onReceiptAvailableChange = React.useCallback((available: boolean) => {
		setReceiptAvailable(available)
	}, [])

	return (
		<div className={cn("flex justify-end", className)}>
			<DropdownMenu>
				<DropdownMenuTrigger
					render={
						<Button
							type="button"
							variant="outline"
							size="icon"
							className="size-9 shrink-0 rounded-lg"
							aria-label={`Actions for ${row.title}`}
						/>
					}
				>
					<HugeiconsIcon icon={MoreVerticalIcon} className="size-4" aria-hidden />
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="min-w-56">
					<DropdownMenuItem onClick={() => onOpen(row)}>
						<HugeiconsIcon icon={ViewIcon} className="size-4" />
						View Details
					</DropdownMenuItem>
					{joinHref ? (
						<DropdownMenuItem
							onClick={() => {
								window.location.assign(joinHref)
							}}
						>
							<HugeiconsIcon icon={Video01Icon} className="size-4" />
							{row.appointment &&
							signerUsesIenSigningPath(
								row.appointment.sessionMode,
								row.appointment.viewerAppearanceMode
							)
								? "Open signing"
								: "Join session"}
						</DropdownMenuItem>
					) : null}
					{receiptAvailable ? (
						<DropdownMenuItem onClick={() => setReceiptOpen(true)}>
							<HugeiconsIcon icon={CreditCardIcon} className="size-4" />
							Payment receipt
						</DropdownMenuItem>
					) : null}
					{canOpenNotes ? (
						<DropdownMenuItem onClick={() => onNotes(row)}>
							<HugeiconsIcon icon={Note01Icon} className="size-4" />
							Consultation Notes
						</DropdownMenuItem>
					) : null}
					{canViewRecording ? (
						<DropdownMenuItem disabled={recordingPending} onClick={() => void openRecording()}>
							<HugeiconsIcon icon={Video01Icon} className="size-4" />
							{recordingPending ? "Opening…" : "View Recording"}
						</DropdownMenuItem>
					) : null}
					{canCancelAppointment || canCancelUpload ? <DropdownMenuSeparator /> : null}
					{canCancelAppointment ? (
						<DropdownMenuItem variant="destructive" onClick={() => setCancelAppointmentOpen(true)}>
							<HugeiconsIcon icon={Cancel01Icon} className="size-4" />
							Cancel
						</DropdownMenuItem>
					) : null}
					{canCancelUpload ? (
						<DropdownMenuItem variant="destructive" onClick={() => setCancelUploadOpen(true)}>
							<HugeiconsIcon icon={Cancel01Icon} className="size-4" />
							Cancel
						</DropdownMenuItem>
					) : null}
				</DropdownMenuContent>
			</DropdownMenu>

			{showReceiptSlot && row.appointment ? (
				<AppointmentPaymentReceiptDisclosure
					isConsultation={row.appointment.appointmentPurpose === "consultation"}
					appointmentId={row.appointment.id}
					appointmentTitle={row.appointment.title}
					status={row.appointment.status}
					variant="compact"
					presentation="dialog"
					billingArrangementFeePhp={row.appointment.quoteExternalPaidFeePhp}
					open={receiptOpen}
					onOpenChange={setReceiptOpen}
					onAvailableChange={onReceiptAvailableChange}
				/>
			) : null}

			{canCancelAppointment && row.appointment ? (
				<ClientCancelAppointmentButton
					appointment={row.appointment}
					open={cancelAppointmentOpen}
					onOpenChange={setCancelAppointmentOpen}
				/>
			) : null}

			{canCancelUpload && row.uploadId ? (
				<CancelUploadDialog
					uploadId={row.uploadId}
					title={row.title}
					isPublicPoolUpload={row.isPublicPoolUpload === true}
					hasAssignedEnp={row.hasAssignedEnp === true}
					open={cancelUploadOpen}
					onOpenChange={setCancelUploadOpen}
				/>
			) : null}
		</div>
	)
}

function DocumentCell({ row }: { row: ClientTransactionRow }) {
	const inviteRoleLabel =
		row.viewerInviteRole === "principal"
			? "Invited as principal"
			: row.viewerInviteRole === "witness"
				? "Invited as witness"
				: "Invited to sign"
	return (
		<div className="flex min-w-0 items-center gap-3">
			<span
				className={cn(
					"flex size-8 shrink-0 items-center justify-center rounded-md",
					"bg-[#0b2a68]/10 text-[#0b2a68] dark:bg-[#6b93ff]/15 dark:text-[#93b4ff]"
				)}
			>
				<HugeiconsIcon
					icon={row.kind === "consultation" ? Message01Icon : File01Icon}
					className="size-4"
					aria-hidden
				/>
			</span>
			<div className="min-w-0">
				<p className={cn("max-w-56 truncate font-semibold", surfaceText.navy)}>{row.title}</p>
				<p className="text-muted-foreground text-xs">{row.reference}</p>
				{row.viewerIsGuestInvitee ? (
					<p className="mt-1">
						<span
							className={cn(
								"inline-flex rounded-md px-2 py-0.5 text-[0.6875rem] font-medium",
								surfaceMark.teal
							)}
						>
							{inviteRoleLabel}
						</span>
					</p>
				) : null}
			</div>
		</div>
	)
}

function TypePill({ row }: { row: ClientTransactionRow }) {
	return (
		<span
			className={cn(
				"inline-flex rounded-md px-2 py-0.5 text-xs font-medium",
				surfaceMark[KIND_TONE[row.kind]]
			)}
		>
			{clientTransactionTypeLabel(row)}
		</span>
	)
}

function EnpCell({ name }: { name: string }) {
	return (
		<div className="flex items-center gap-2">
			<Avatar className="size-8">
				<AvatarFallback className={cn("text-[0.65rem] font-medium", avatarColor())}>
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
			<HugeiconsIcon
				icon={Calendar03Icon}
				className={cn("mt-0.5 size-4 shrink-0", surfaceText.teal)}
				aria-hidden
			/>
			<span>
				<span className="text-foreground block">{format(start, "MMM d, yyyy")}</span>
				<span className="text-xs">{format(start, "h:mm a")}</span>
			</span>
		</div>
	)
}

function CancelUploadDialog({
	uploadId,
	title,
	isPublicPoolUpload,
	hasAssignedEnp,
	open,
	onOpenChange,
}: {
	uploadId: string
	title: string
	isPublicPoolUpload: boolean
	hasAssignedEnp: boolean
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const cancel = useCancelDocumentReviewRequestMutation()

	async function confirm(poolAction?: PublicPoolCancelAction) {
		try {
			await cancel.mutateAsync({ id: uploadId, poolAction })
			toast.success(
				poolAction === "return_to_pool"
					? "Upload is available in the public pool"
					: poolAction === "cancel_completely"
						? "Upload cancelled completely"
						: "Upload cancelled"
			)
			onOpenChange(false)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not cancel this upload"))
		}
	}

	if (isPublicPoolUpload) {
		return (
			<PublicPoolCancelDialog
				open={open}
				onOpenChange={onOpenChange}
				hasAssignedEnp={hasAssignedEnp}
				pending={cancel.isPending}
				onConfirm={poolAction => void confirm(poolAction)}
			/>
		)
	}

	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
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
	)
}

function PolicyCard({
	icon,
	title,
	body,
	tone,
}: {
	icon: typeof CreditCardIcon
	title: string
	body: React.ReactNode
	tone: SurfaceTone
}) {
	return (
		<section className={cn(flatCardClass, "flex gap-3.5 p-4 sm:px-[22px] sm:py-5")}>
			<FlatCardIcon icon={icon} tone={tone} />
			<div className="min-w-0 space-y-1">
				<p className={flatCardTitleClass}>{title}</p>
				<p className={flatCardBodyClass}>{body}</p>
			</div>
		</section>
	)
}
