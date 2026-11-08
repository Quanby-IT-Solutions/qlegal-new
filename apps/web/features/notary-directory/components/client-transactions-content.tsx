"use client"

import * as React from "react"
import type { Route } from "next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
	Calendar03Icon,
	Cancel01Icon,
	CreditCardIcon,
	Download04Icon,
	File01Icon,
	InformationCircleIcon,
	LeftToRightListBulletIcon,
	Message01Icon,
	MoreVerticalIcon,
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

import {
	signerUsesIenSigningPath,
	type Appointment,
	type AppointmentAttachment,
	type DocumentReviewRequest,
	type MeetingRecording,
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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	surfaceMark,
	surfaceRail,
	surfaceSolid,
	surfaceText,
	type SurfaceTone,
} from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"
import { AppointmentPaymentReceiptDisclosure } from "@/features/appointments/components/appointment-payment-receipt-disclosure"
import { ClientCancelAppointmentButton } from "@/features/appointments/components/client-cancel-appointment-button"
import { PrincipalIenSigningContent } from "@/features/appointments/components/principal-ien-signing-content"
import { canClientCancelAppointment } from "@/features/appointments/lib/can-client-cancel-appointment"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { useCancelDocumentReviewRequestMutation } from "@/features/document-review/api/document-review.hooks"
import { DocumentReviewPagination } from "@/features/document-review/components/document-review-pagination"
import { LandingUploadResumeHandler } from "@/features/document-review/components/landing-upload-resume-handler"
import { clampPage } from "@/features/document-review/lib/document-review-pagination"
import {
	downloadReviewFile,
	openReviewFile,
} from "@/features/document-review/lib/review-file-actions"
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
import { BookNotarizationBookingQuotes } from "./book-notarization-booking-quotes"
import { BookNotarizationPageActions } from "./book-notarization-page-actions"
import { StatusPill } from "./client-status-pill"
import { FindLawyerDirectory, FindNotaryDirectory } from "./transaction-directories"
import { TransactionsCalendar } from "./transactions-calendar"

const PAGE_SIZE = 8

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
	{ key: "find-notary", label: "Book a Notarization", icon: StampFreeIcons },
	{ key: "find-lawyer", label: "Book a Consultation", icon: UserMultiple02Icon },
]

const STATUS_FILTERS: { value: ClientTransactionStatus | "all"; label: string }[] = [
	{ value: "all", label: "All Statuses" },
	{ value: "scheduled", label: "Scheduled" },
	{ value: "in_session", label: "In session" },
	{ value: "completed", label: "Completed" },
	{ value: "incomplete", label: "Session ended" },
	{ value: "cancelled", label: "Cancelled" },
	{ value: "pending", label: "For Review" },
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

	const uploadButtonClass = "h-9 px-4"
	/** Both cards below the list share one full-width action button. */
	const cardActionClass = "h-9 w-full"

	return (
		<div className="space-y-5">
			<LandingUploadResumeHandler />
			<BookNotarizationBookingQuotes />

			<div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
				<div className="space-y-1">
					<h1 className={cn("text-2xl font-semibold tracking-tight", surfaceText.navy)}>
						Transactions
					</h1>
					<p className="text-muted-foreground max-w-2xl text-sm">
						View and manage your notarizations, consultations, and documents — all in one place.
					</p>
				</div>
				<div className="flex shrink-0 items-center gap-2">
					<PrincipalBookNotarizationGuidesMenu />
					{/*
					 * No upload on the Consultations tab: a consultation is booked directly with a
					 * lawyer through "Book a Consultation", never sent to the shared pool the way an
					 * upload is. The component stays mounted either way — it owns the dialog the
					 * lawyer directory hands off to (`upload=1` with a locked professional).
					 */}
					<BookNotarizationPageActions
						label="Upload Document"
						className={uploadButtonClass}
						showButton={location.tab !== "consultation"}
					/>
				</div>
			</div>

			<div className="grid gap-4 lg:grid-cols-2">
				<PolicyCard
					icon={CreditCardIcon}
					tone="navy"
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
					icon={Calendar03Icon}
					tone="crimson"
					title="Cancellation Policy"
					body={
						<>
							You may cancel a scheduled notarization{" "}
							<strong>at least 4 hours before your appointment</strong>. Cancellations made less
							than 4 hours before the schedule are not allowed.
						</>
					}
				/>
			</div>

			<div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
				<div role="tablist" aria-label="Transactions" className="flex flex-wrap gap-2">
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
									"inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors",
									selected
										? cn(surfaceSolid.navy, "shadow-sm")
										: cn(
												"border-border bg-card text-foreground border",
												"hover:bg-[color-mix(in_srgb,var(--brand-navy,#0b2a68)_6%,transparent)] dark:hover:bg-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_12%,transparent)]"
											)
								)}
							>
								<HugeiconsIcon icon={tab.icon} className="size-4" aria-hidden />
								{tab.label}
							</button>
						)
					})}
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{DIRECTORY_ACTIONS.map(action => {
						const open = location.tab === action.key
						return (
							<Button
								key={action.key}
								type="button"
								variant="outline"
								// A destination, not a panel: `aria-current`, never `aria-selected`.
								aria-current={open ? "page" : undefined}
								onClick={() => navigate({ tab: action.key })}
								// Brand ink and a tinted border, so an action does not read as a
								// fourth grey tab: the split only helps if the eye can see it.
								className={cn(
									"h-9 gap-2 border-[color-mix(in_srgb,var(--brand-navy,#0b2a68)_28%,transparent)] dark:border-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_35%,transparent)]",
									surfaceText.navy,
									open && surfaceMark.navy
								)}
							>
								<HugeiconsIcon icon={action.icon} className="size-4" aria-hidden />
								{action.label}
							</Button>
						)
					})}
				</div>
			</div>

			{location.tab === "find-lawyer" ? (
				<FindLawyerDirectory />
			) : location.tab === "find-notary" ? (
				<FindNotaryDirectory />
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
						<label className="relative max-w-xs min-w-40 grow basis-52">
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
							className="border-border bg-card ml-auto inline-flex shrink-0 rounded-xl border p-1"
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
				className={cn(
					"border-border bg-card flex flex-col gap-3 rounded-xl border border-l-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between",
					surfaceRail.teal
				)}
			>
				<div className="flex gap-3">
					<span
						className={cn(
							"flex size-8 shrink-0 items-center justify-center rounded-md",
							surfaceMark.teal
						)}
					>
						<HugeiconsIcon icon={InformationCircleIcon} className="size-4" aria-hidden />
					</span>
					<div className="space-y-1 text-sm">
						<p className={cn("font-medium", surfaceText.navy)}>Need to cancel or reschedule?</p>
						<p className="text-muted-foreground max-w-3xl">
							You can cancel a scheduled notarization at least 4 hours before your appointment. If
							you need to reschedule, please cancel the booking and create a new schedule.
						</p>
					</div>
				</div>
				<Button
					type="button"
					variant="outline"
					className="h-9 shrink-0"
					onClick={() => setPolicyOpen(true)}
				>
					Learn More
				</Button>
			</section>

			<div className="grid gap-4 lg:grid-cols-2">
				<section
					className={cn("border-border bg-card rounded-xl border border-l-4 p-5", surfaceRail.navy)}
				>
					<div className="mb-4 flex gap-3">
						<span
							className={cn("flex size-8 items-center justify-center rounded-md", surfaceMark.navy)}
						>
							<HugeiconsIcon icon={File01Icon} className="size-4" aria-hidden />
						</span>
						<div>
							<h2 className={cn("text-sm font-medium", surfaceText.navy)}>
								Start a New Notarization
							</h2>
							<p className="text-muted-foreground text-sm">
								Upload your document and schedule a session with an ENP.
							</p>
						</div>
					</div>
					<BookNotarizationPageActions
						label="Upload Document"
						listenForInvite={false}
						tourAnchor={false}
						block
						className={cardActionClass}
					/>
				</section>
				<section
					className={cn("border-border bg-card rounded-xl border border-l-4 p-5", surfaceRail.teal)}
				>
					<div className="mb-4 flex gap-3">
						<span
							className={cn("flex size-8 items-center justify-center rounded-md", surfaceMark.teal)}
						>
							<HugeiconsIcon icon={StampFreeIcons} className="size-4" aria-hidden />
						</span>
						<div>
							<h2 className={cn("text-sm font-medium", surfaceText.navy)}>Choose a Notary</h2>
							<p className="text-muted-foreground text-sm">
								Browse accredited notaries and book with the one you pick.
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
		<section
			className={cn(
				"border-border bg-card flex gap-3 rounded-xl border border-l-4 p-4",
				surfaceRail[tone]
			)}
		>
			<span
				className={cn(
					"flex size-8 shrink-0 items-center justify-center rounded-md",
					surfaceMark[tone]
				)}
			>
				<HugeiconsIcon icon={icon} className="size-4" aria-hidden />
			</span>
			<div className="space-y-1 text-sm">
				<p className={cn("font-medium", surfaceText.navy)}>{title}</p>
				<p className="text-muted-foreground leading-relaxed">{body}</p>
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
						<TransactionActions
							row={row}
							onOpen={onOpen}
							onNotes={onNotes}
							recordingQuery={recordingQuery}
							recordings={recordings}
							recordingNow={recordingNow}
							className="justify-stretch"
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
	const [downloadPending, setDownloadPending] = React.useState(false)
	const [recordingPending, setRecordingPending] = React.useState(false)

	const invitee = row.viewerIsGuestInvitee
	const joinHref =
		invitee && row.appointment ? guestInviteJoinHref(row.appointment) : null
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
	const canDownload =
		!invitee && completed && row.kind !== "consultation" && Boolean(row.appointment)
	const canOpenNotes = !invitee && completed && row.kind === "consultation"
	const showReceiptSlot = !invitee && sessionClosed && Boolean(row.appointment)

	async function downloadNotarized() {
		if (!row.appointment) return
		setDownloadPending(true)
		try {
			const files =
				(await // eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
				(orpcClient as any).appointment.listAttachments({
					id: row.appointment.id,
				})) as AppointmentAttachment[]
			const file =
				files.find(item =>
					/notar/i.test(`${item.documentName ?? ""} ${item.documentType ?? ""}`)
				) ?? files[0]
			if (!file) {
				toast.message(
					"Please wait, your document is still processing. We will notify you once your document is ready."
				)
				return
			}
			await downloadReviewFile(file.fileObjectId, file.documentName ?? row.title)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not download the notarized document"))
		} finally {
			setDownloadPending(false)
		}
	}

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
							aria-label="Actions"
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
					{canDownload ? (
						<DropdownMenuItem
							disabled={downloadPending}
							onClick={() => void downloadNotarized()}
						>
							<HugeiconsIcon icon={Download04Icon} className="size-4" />
							{downloadPending ? "Downloading…" : "Download Notarized Document"}
						</DropdownMenuItem>
					) : null}
					{canOpenNotes ? (
						<DropdownMenuItem onClick={() => onNotes(row)}>
							<HugeiconsIcon icon={Note01Icon} className="size-4" />
							Consultation Notes
						</DropdownMenuItem>
					) : null}
					{canViewRecording ? (
						<DropdownMenuItem
							disabled={recordingPending}
							onClick={() => void openRecording()}
						>
							<HugeiconsIcon icon={Video01Icon} className="size-4" />
							{recordingPending ? "Opening…" : "View Recording"}
						</DropdownMenuItem>
					) : null}
					{canCancelAppointment || canCancelUpload ? <DropdownMenuSeparator /> : null}
					{canCancelAppointment ? (
						<DropdownMenuItem
							variant="destructive"
							onClick={() => setCancelAppointmentOpen(true)}
						>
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
			? "Principal"
			: row.viewerInviteRole === "witness"
				? "Witness"
				: null
	return (
		<div className="flex min-w-0 items-center gap-3">
			<span
				className={cn(
					"flex size-8 shrink-0 items-center justify-center rounded-md",
					surfaceMark[KIND_TONE[row.kind]]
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
							Invited to sign
							{inviteRoleLabel ? ` · ${inviteRoleLabel}` : ""}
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
	open,
	onOpenChange,
}: {
	uploadId: string
	title: string
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const cancel = useCancelDocumentReviewRequestMutation()

	async function confirm() {
		try {
			await cancel.mutateAsync(uploadId)
			toast.success("Upload cancelled")
			onOpenChange(false)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not cancel this upload"))
		}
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
