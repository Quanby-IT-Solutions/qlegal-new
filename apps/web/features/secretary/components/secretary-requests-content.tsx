"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
	ArrowDown01Icon,
	Download04FreeIcons,
	Search01Icon,
	Tick02Icon,
	UserGroupIcon,
	ViewFreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { createPortal } from "react-dom"
import { toast } from "sonner"

import type {
	SecretaryAppointment,
	SecretaryAssignedEnp,
	SecretaryCancelledAppointment,
	SecretaryDocumentReview,
	SecretaryQuicksignProject,
	SecretaryReassignment,
	SecretaryRequestFile,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/core/components/ui/command"
import { Input } from "@/core/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn, getInitials } from "@/core/lib/utils"
import { useDocumentReviewRequestQuery } from "@/features/document-review/api/document-review.hooks"
import { SendReviewQuoteDialog } from "@/features/document-review/components/send-review-quote-dialog"
import {
	REVIEW_STATUS_VARIANT,
	reviewStatusLabel,
	type ReviewRequestStatus,
} from "@/features/document-review/lib/constants"
import {
	downloadReviewFile,
	openReviewFile,
} from "@/features/document-review/lib/review-file-actions"
import type { SecretaryComposeAttachment } from "@/features/messages/lib/secretary-compose-draft"
import {
	useSecretaryAppointmentsQuery,
	useSecretaryAssignedEnpsQuery,
	useSecretaryCancelledAppointmentsQuery,
	useSecretaryAppointmentReassignmentsQuery,
	useSecretaryDocumentReviewsQuery,
	useSecretaryQuicksignProjectsQuery,
} from "@/features/secretary/api/secretary.hooks"
import { SecretaryMessageClientButton } from "@/features/secretary/components/secretary-message-client-button"
import { SecretaryReassignEnpDialog } from "@/features/secretary/components/secretary-reassign-enp-dialog"
import { secretaryReassignmentDisplay } from "@/features/secretary/lib/reassignment-display"
import {
	appointmentStatusLabel,
	isSecretaryUploadsView,
	partitionSecretaryAppointments,
	SECRETARY_BOOKED_APPOINTMENT_STATUSES,
	SECRETARY_CLOSED_UPLOAD_STATUSES,
	SECRETARY_REQUEST_VIEWS,
	secretaryAppointmentsWhenFromParam,
	secretaryRequestsSearchParams,
	secretaryRequestsViewFromSearch,
	secretaryStatusListParam,
	type SecretaryAppointmentsWhen,
	type SecretaryRequestsView,
} from "@/features/secretary/lib/secretary-requests-view"

function reviewComposeAttachments(row: SecretaryDocumentReview): SecretaryComposeAttachment[] {
	return row.files.map(file => ({
		fileObjectId: file.fileObjectId,
		displayName: file.displayName,
		enpName: row.enpName,
		sourceKind: "uploads",
		sourceLabel: row.title,
		status: reviewStatusLabel(row.status as ReviewRequestStatus),
		notarizationType: row.notarizationType,
		sessionMode: row.sessionMode,
		signingMode: row.signingMode,
	}))
}

function appointmentComposeAttachments(row: SecretaryAppointment): SecretaryComposeAttachment[] {
	return row.files.map(file => ({
		fileObjectId: file.fileObjectId,
		displayName: file.displayName,
		enpName: row.enpName,
		sourceKind: "appointments",
		sourceLabel: row.title,
		status: appointmentStatusLabel(row.status),
		scheduledAt: row.scheduledAt,
		notarizationType: row.notarizationType,
		sessionMode: row.sessionMode,
	}))
}

function quicksignComposeAttachments(row: SecretaryQuicksignProject): SecretaryComposeAttachment[] {
	return [
		{
			fileObjectId: row.documentFileObjectId,
			displayName: row.title,
			enpName: row.enpName,
			sourceKind: "quicksign",
			sourceLabel: row.title,
			status: row.status,
			signingMode: row.signingMode,
		},
	]
}

const PAGE_INPUT = { limit: 50, offset: 0 }

const EMPTY_COPY: Record<SecretaryRequestsView, string> = {
	needs_quote: "No documents waiting for a quote.",
	quote_sent: "No quotes waiting on the client.",
	closed: "No closed uploads.",
	cancelled: "No ENP-cancelled appointments need reassignment.",
	reassigned: "No pending or accepted ENP reassignments.",
	appointments: "No booked appointments in this view.",
	quicksign: "No IEN sessions found.",
}

function formatDateTime(value: string): string {
	const d = new Date(value)
	if (Number.isNaN(d.getTime())) return value.slice(0, 16)
	return d.toLocaleString()
}

function listItems<T>(data: { items?: T[] } | undefined): T[] {
	return data?.items ?? []
}

function pageTotal(data: { total?: number } | undefined): number | undefined {
	return typeof data?.total === "number" ? data.total : undefined
}

function matchesSearch(row: Record<string, unknown>, query: string): boolean {
	const normalizedQuery = query.trim().toLowerCase()
	if (!normalizedQuery) return true

	return Object.values(row).some(value => {
		if (typeof value !== "string" && typeof value !== "number") return false
		return String(value).toLowerCase().includes(normalizedQuery)
	})
}

export function SecretaryRequestsContent() {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const [enpUserId, setEnpUserId] = React.useState("all")
	const [searchQuery, setSearchQuery] = React.useState("")
	const view = secretaryRequestsViewFromSearch(searchParams)
	const appointmentsWhen = secretaryAppointmentsWhenFromParam(searchParams.get("when"))
	const scopedInput = enpUserId === "all" ? PAGE_INPUT : { ...PAGE_INPUT, enpUserId }
	const enpsQ = useSecretaryAssignedEnpsQuery()
	const needsQuoteQ = useSecretaryDocumentReviewsQuery({ ...scopedInput, status: "pending" })
	const quoteSentQ = useSecretaryDocumentReviewsQuery({
		...scopedInput,
		status: "quote_sent",
	})
	const cancelledQ = useSecretaryCancelledAppointmentsQuery(scopedInput)
	const reassignedQ = useSecretaryAppointmentReassignmentsQuery(scopedInput, {
		enabled: view === "reassigned",
	})
	const closedUploadsQ = useSecretaryDocumentReviewsQuery({
		...scopedInput,
		status: secretaryStatusListParam(SECRETARY_CLOSED_UPLOAD_STATUSES),
	})
	const appointmentsQ = useSecretaryAppointmentsQuery(
		{ ...scopedInput, status: secretaryStatusListParam(SECRETARY_BOOKED_APPOINTMENT_STATUSES) },
		{ enabled: view === "appointments" }
	)
	const quicksignQ = useSecretaryQuicksignProjectsQuery(scopedInput, {
		enabled: view === "quicksign",
	})
	const uploadQueries = {
		needs_quote: needsQuoteQ,
		quote_sent: quoteSentQ,
		closed: closedUploadsQ,
	} as const
	const activeUploadsQ = isSecretaryUploadsView(view) ? uploadQueries[view] : needsQuoteQ
	const reviews = listItems<SecretaryDocumentReview>(
		activeUploadsQ.data as { items?: SecretaryDocumentReview[] } | undefined
	)
	const bookedAppointments = listItems<SecretaryAppointment>(
		appointmentsQ.data as { items?: SecretaryAppointment[] } | undefined
	)
	const cancelledAppointments = listItems<SecretaryCancelledAppointment>(
		cancelledQ.data as { items?: SecretaryCancelledAppointment[] } | undefined
	)
	const [nowMs] = React.useState(() => Date.now())
	const appointmentBuckets = partitionSecretaryAppointments(bookedAppointments, nowMs)
	const appointments = appointmentBuckets[appointmentsWhen]
	const projects = listItems<SecretaryQuicksignProject>(
		quicksignQ.data as { items?: SecretaryQuicksignProject[] } | undefined
	)
	const filteredReviews = reviews.filter(row => matchesSearch(row, searchQuery))
	const filteredCancelledAppointments = cancelledAppointments.filter(row =>
		matchesSearch(row, searchQuery)
	)
	const reassignmentRows = listItems<SecretaryReassignment>(
		reassignedQ.data as { items?: SecretaryReassignment[] } | undefined
	)
	const filteredReassignmentRows = reassignmentRows.filter(row =>
		JSON.stringify(row).toLowerCase().includes(searchQuery.trim().toLowerCase())
	)
	const filteredAppointments = appointments.filter(row => matchesSearch(row, searchQuery))
	const filteredProjects = projects.filter(row => matchesSearch(row, searchQuery))
	const viewCounts: Partial<Record<SecretaryRequestsView, number | undefined>> = {
		needs_quote: pageTotal(needsQuoteQ.data as { total?: number } | undefined),
		quote_sent: pageTotal(quoteSentQ.data as { total?: number } | undefined),
		cancelled: pageTotal(cancelledQ.data as { total?: number } | undefined),
		reassigned: pageTotal(reassignedQ.data as { total?: number } | undefined),
		closed: pageTotal(closedUploadsQ.data as { total?: number } | undefined),
	}
	const awaitingClientCount = cancelledAppointments.filter(
		row => row.activeReassignmentProposal?.status === "pending"
	).length
	const needsReassignmentCount = cancelledAppointments.filter(
		row => !row.activeReassignmentProposal
	).length

	function replaceView(next: {
		view: SecretaryRequestsView
		appointmentsWhen: SecretaryAppointmentsWhen
	}) {
		const qs = secretaryRequestsSearchParams(next).toString()
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
	}

	return (
		<div className="space-y-4">
			<div className="grid gap-3 md:grid-cols-3">
				<QueueSummary label="Cancelled" value={pageTotal(cancelledQ.data) ?? 0} helper="All time" />
				<QueueSummary
					label="Needs Reassignment"
					value={needsReassignmentCount}
					helper="Ready to assign"
				/>
				<QueueSummary
					label="Awaiting Client"
					value={awaitingClientCount}
					helper="Pending confirmation"
				/>
			</div>

			<Card>
				<CardContent className="p-4">
					<div className="grid items-end gap-3 lg:grid-cols-[minmax(280px,1fr)_minmax(240px,320px)_auto]">
						<div className="space-y-1.5">
							<label
								htmlFor="secretary-requests-search"
								className="text-muted-foreground text-xs font-medium"
							>
								Search
							</label>
							<div className="relative">
								<HugeiconsIcon
									icon={Search01Icon}
									className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
									strokeWidth={2}
								/>
								<Input
									id="secretary-requests-search"
									value={searchQuery}
									onChange={event => setSearchQuery(event.target.value)}
									placeholder="Search by title, ENP, status, or reference..."
									className="h-9 pl-8"
								/>
							</div>
						</div>

						<EnpFilter
							enps={enpsQ.data ?? []}
							value={enpUserId}
							loading={enpsQ.isPending}
							onValueChange={setEnpUserId}
						/>

						<div className="flex lg:justify-end">
							<Button
								type="button"
								variant="outline"
								size="lg"
								className="min-w-20"
								onClick={() => {
									setEnpUserId("all")
									setSearchQuery("")
								}}
							>
								Reset
							</Button>
						</div>
					</div>
				</CardContent>
			</Card>

			<Card>
				<CardContent className="space-y-4 p-4">
					<div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
						<nav
							className="border-border flex min-w-0 flex-wrap gap-1 border-b"
							aria-label="Request views"
						>
							{SECRETARY_REQUEST_VIEWS.map(item => {
								const selected = view === item.id
								const count = viewCounts[item.id]
								return (
									<button
										key={item.id}
										type="button"
										aria-current={selected ? "page" : undefined}
										className={cn(
											"-mb-px flex h-9 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm transition-colors",
											selected
												? "border-primary text-primary font-medium"
												: "text-muted-foreground hover:text-foreground border-transparent"
										)}
										onClick={() =>
											replaceView({
												view: item.id,
												appointmentsWhen,
											})
										}
									>
										{item.label}
										{typeof count === "number" ? (
											<span
												className={cn(
													"rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums",
													selected ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
												)}
											>
												{count}
											</span>
										) : null}
									</button>
								)
							})}
						</nav>

						{view === "appointments" ? (
							<div className="space-y-1.5">
								<label className="text-muted-foreground text-xs font-medium">
									Appointment timing
								</label>
								<Select
									value={appointmentsWhen}
									onValueChange={value =>
										replaceView({
											view: "appointments",
											appointmentsWhen: secretaryAppointmentsWhenFromParam(value),
										})
									}
								>
									<SelectTrigger
										className="h-9 w-full min-w-44 sm:w-48"
										aria-label="Appointment timing"
									>
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="upcoming">Upcoming</SelectItem>
										<SelectItem value="in_session">In session</SelectItem>
										<SelectItem value="past">Past</SelectItem>
									</SelectContent>
								</Select>
							</div>
						) : null}
					</div>

					{isSecretaryUploadsView(view) ? (
						<DocumentReviewsTable
							rows={filteredReviews}
							loading={activeUploadsQ.isPending}
							empty={EMPTY_COPY[view]}
						/>
					) : null}
					{view === "cancelled" ? (
						<CancelledAppointmentsTable
							rows={filteredCancelledAppointments}
							loading={cancelledQ.isPending}
							empty={EMPTY_COPY.cancelled}
						/>
					) : null}
					{view === "reassigned" ? (
						<ReassignmentsTable
							rows={filteredReassignmentRows}
							loading={reassignedQ.isPending}
							empty={EMPTY_COPY.reassigned}
						/>
					) : null}
					{view === "appointments" ? (
						<AppointmentsTable
							rows={filteredAppointments}
							loading={appointmentsQ.isPending}
							empty={
								appointmentsWhen === "upcoming"
									? "No upcoming appointments."
									: appointmentsWhen === "in_session"
										? "No sessions in progress."
										: "No past appointments."
							}
						/>
					) : null}
					{view === "quicksign" ? (
						<QuicksignTable rows={filteredProjects} loading={quicksignQ.isPending} />
					) : null}
				</CardContent>
			</Card>
		</div>
	)
}

function QueueSummary({ label, value, helper }: { label: string; value: number; helper: string }) {
	return (
		<Card>
			<CardContent className="flex items-center gap-3 p-4">
				<div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
					<HugeiconsIcon icon={UserGroupIcon} className="size-5" strokeWidth={2} />
				</div>
				<div className="min-w-0">
					<p className="text-muted-foreground truncate text-xs font-medium">{label}</p>
					<p className="text-2xl leading-tight font-semibold tabular-nums">{value}</p>
					<p className="text-muted-foreground truncate text-xs">{helper}</p>
				</div>
			</CardContent>
		</Card>
	)
}

function EnpFilter({
	enps,
	value,
	loading,
	onValueChange,
}: {
	enps: SecretaryAssignedEnp[]
	value: string
	loading: boolean
	onValueChange: (value: string) => void
}) {
	const [open, setOpen] = React.useState(false)
	const [dropdownRect, setDropdownRect] = React.useState<{
		top: number
		left: number
		width: number
		listMaxHeight: number
	} | null>(null)
	const rootRef = React.useRef<HTMLDivElement | null>(null)
	const triggerRef = React.useRef<HTMLDivElement | null>(null)
	const dropdownRef = React.useRef<HTMLDivElement | null>(null)
	const listboxId = React.useId()
	const selectedEnp = enps.find(enp => enp.id === value)
	const selectedLabel = selectedEnp?.name ?? "All assigned ENPs"

	const updateDropdownRect = React.useCallback(() => {
		const trigger = triggerRef.current
		if (!trigger) return

		const rect = trigger.getBoundingClientRect()
		const viewportWidth = window.innerWidth
		const viewportHeight = window.innerHeight
		const width = Math.min(448, viewportWidth - 32)
		const left = Math.min(Math.max(16, rect.left), viewportWidth - width - 16)
		const belowTop = rect.bottom + 8
		const belowSpace = viewportHeight - belowTop - 16
		const listMaxHeight = Math.max(160, Math.min(288, belowSpace - 52))

		setDropdownRect({ top: belowTop, left, width, listMaxHeight })
	}, [])

	React.useLayoutEffect(() => {
		if (open) {
			updateDropdownRect()
		}
	}, [open, updateDropdownRect])

	React.useEffect(() => {
		if (!open) return

		function handlePointerDown(event: PointerEvent) {
			const target = event.target as Node
			if (!rootRef.current?.contains(target) && !dropdownRef.current?.contains(target)) {
				setOpen(false)
			}
		}

		function handleKeyDown(event: KeyboardEvent) {
			if (event.key === "Escape") {
				setOpen(false)
			}
		}

		function handlePositionChange() {
			updateDropdownRect()
		}

		document.addEventListener("pointerdown", handlePointerDown)
		document.addEventListener("keydown", handleKeyDown)
		window.addEventListener("resize", handlePositionChange)
		window.addEventListener("scroll", handlePositionChange, true)
		return () => {
			document.removeEventListener("pointerdown", handlePointerDown)
			document.removeEventListener("keydown", handleKeyDown)
			window.removeEventListener("resize", handlePositionChange)
			window.removeEventListener("scroll", handlePositionChange, true)
		}
	}, [open, updateDropdownRect])

	return (
		<div ref={rootRef} className="space-y-1.5">
			<label className="text-muted-foreground text-xs font-medium">ENP</label>
			<div ref={triggerRef}>
				<Button
					type="button"
					variant="outline"
					size="lg"
					className="h-9 w-full justify-between gap-3 px-3 active:translate-y-0"
					aria-controls={listboxId}
					aria-expanded={open}
					aria-haspopup="listbox"
					aria-label="Assigned ENP"
					onClick={() => setOpen(current => !current)}
				>
					<span className="min-w-0 truncate text-left">{selectedLabel}</span>
					<HugeiconsIcon
						icon={ArrowDown01Icon}
						className="text-muted-foreground size-4 shrink-0"
						strokeWidth={2}
					/>
				</Button>
			</div>
			{open && dropdownRect
				? createPortal(
						<div
							ref={dropdownRef}
							id={listboxId}
							role="listbox"
							className="bg-popover text-popover-foreground ring-foreground/10 fixed z-[100] overflow-hidden rounded-lg shadow-md ring-1"
							style={
								{
									"top": dropdownRect.top,
									"left": dropdownRect.left,
									"width": dropdownRect.width,
									"--enp-filter-list-max-height": `${dropdownRect.listMaxHeight}px`,
								} as React.CSSProperties
							}
						>
							<Command>
								<CommandInput placeholder="Search ENP by name or email..." />
								<CommandList className="max-h-[var(--enp-filter-list-max-height)]">
									<CommandEmpty>{loading ? "Loading ENPs..." : "No ENPs found."}</CommandEmpty>
									<CommandGroup>
										<CommandItem
											value="all assigned enps"
											data-checked={value === "all"}
											onSelect={() => {
												onValueChange("all")
												setOpen(false)
											}}
										>
											<div className="min-w-0 flex-1">
												<p className="truncate font-medium">All assigned ENPs</p>
												<p className="text-muted-foreground group-hover/command-item:text-primary-foreground truncate text-xs">
													Show every request assigned to this secretary
												</p>
											</div>
										</CommandItem>
										{enps.map(enp => (
											<CommandItem
												key={enp.id}
												value={`${enp.name} ${enp.email}`}
												data-checked={value === enp.id}
												onSelect={() => {
													onValueChange(enp.id)
													setOpen(false)
												}}
											>
												<div className="bg-primary/10 text-primary group-hover/command-item:bg-primary-foreground/20 group-hover/command-item:text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
													{getInitials(enp.name)}
												</div>
												<div className="min-w-0 flex-1">
													<p className="truncate font-medium">{enp.name}</p>
													<p className="text-muted-foreground group-hover/command-item:text-primary-foreground truncate text-xs">
														{enp.email}
													</p>
												</div>
												{value === enp.id ? (
													<HugeiconsIcon
														icon={Tick02Icon}
														className="size-4 shrink-0"
														strokeWidth={2}
													/>
												) : null}
											</CommandItem>
										))}
									</CommandGroup>
								</CommandList>
							</Command>
						</div>,
						document.body
					)
				: null}
		</div>
	)
}

function formatPhp(amount: number | null | undefined): string {
	if (typeof amount !== "number") return "No credit"
	return new Intl.NumberFormat("en-PH", {
		style: "currency",
		currency: "PHP",
		maximumFractionDigits: 0,
	}).format(amount)
}

function CancelledAppointmentsTable({
	rows,
	loading,
	empty,
}: {
	rows: SecretaryCancelledAppointment[]
	loading: boolean
	empty: string
}) {
	return (
		<ReadonlyTable
			loading={loading}
			empty={empty}
			headers={["Appointment", "Cancelled By", "Client Wallet", "Reassignment", "Actions"]}
			rows={rows.map(row => {
				const reassignment = secretaryReassignmentDisplay(row)
				const walletCredit = row.releasedPaymentCreditPhp ?? row.quoteTotalPhp
				return [
					<div key="appointment" className="min-w-0 space-y-1">
						<p className="max-w-56 truncate font-medium">{row.title}</p>
						<p className="text-muted-foreground text-xs">{formatDateTime(row.scheduledAt)}</p>
					</div>,
					<div key="cancelled-by" className="min-w-0 space-y-1">
						<p className="max-w-40 truncate text-sm">{row.enpName}</p>
						{row.declineReason ? (
							<p className="text-muted-foreground max-w-48 truncate text-xs">{row.declineReason}</p>
						) : null}
					</div>,
					<div key="wallet" className="min-w-44 space-y-1.5">
						<p className="text-sm font-semibold tabular-nums">{formatPhp(walletCredit)}</p>
						<div className="flex flex-wrap items-center gap-1.5">
							<Badge variant={row.bookingPaymentMethod === "online" ? "secondary" : "outline"}>
								{row.bookingPaymentMethod === "online" ? "Credited to client" : "No online payment"}
							</Badge>
							{typeof row.quoteTotalPhp === "number" && row.quoteTotalPhp > 0 ? (
								<span className="text-muted-foreground text-xs tabular-nums">
									from {formatPhp(row.quoteTotalPhp)}
								</span>
							) : null}
						</div>
					</div>,
					<div key="reassignment" className="min-w-0 space-y-1">
						<Badge variant={reassignment.badgeVariant}>{reassignment.label}</Badge>
						{reassignment.enpName ? (
							<p className="text-muted-foreground max-w-48 truncate text-xs">
								Assigned to {reassignment.enpName}
							</p>
						) : null}
					</div>,
					<RequestActions key="actions">
						<SecretaryReviewFilesButton files={row.files} />
						<SecretaryMessageClientButton
							clientUserId={row.clientUserId}
							sourceLabel={row.title}
							attachments={appointmentComposeAttachments(row)}
						/>
						{reassignment.assigned ? null : <SecretaryReassignEnpDialog appointment={row} />}
					</RequestActions>,
				]
			})}
		/>
	)
}

function ReassignmentsTable({
	rows,
	loading,
	empty,
}: {
	rows: SecretaryReassignment[]
	loading: boolean
	empty: string
}) {
	return (
		<ReadonlyTable
			loading={loading}
			empty={empty}
			headers={["Appointment", "Original ENP", "Proposed ENP", "Status", "Replacement"]}
			rows={rows.map(row => [
				<div key="appointment" className="min-w-0 space-y-1">
					<p className="max-w-56 truncate font-medium">{row.sourceAppointment.title}</p>
					<p className="text-muted-foreground text-xs">
						{formatDateTime(row.sourceAppointment.scheduledAt)}
					</p>
				</div>,
				row.proposal.originalEnpName,
				<div key="proposed" className="min-w-0 space-y-1">
					<p>{row.proposal.proposedEnpName}</p>
					{row.proposal.secretaryNote ? (
						<p className="text-muted-foreground max-w-48 truncate text-xs">
							{row.proposal.secretaryNote}
						</p>
					) : null}
				</div>,
				<Badge key="status" variant={row.proposal.status === "accepted" ? "secondary" : "outline"}>
					{row.proposal.status === "accepted" ? "Reassigned" : "Awaiting client"}
				</Badge>,
				row.replacementAppointment ? (
					<div key="replacement" className="space-y-1">
						<Badge variant="secondary">
							{appointmentStatusLabel(row.replacementAppointment.status)}
						</Badge>
						<p className="text-muted-foreground text-xs">
							{formatDateTime(row.replacementAppointment.scheduledAt)}
						</p>
					</div>
				) : (
					<span key="replacement-unavailable" className="text-muted-foreground text-xs">
						{row.proposal.status === "accepted" ? "Replacement unavailable" : "Pending client decision"}
					</span>
				),
			])}
		/>
	)
}

function AppointmentsTable({
	rows,
	loading,
	empty,
}: {
	rows: SecretaryAppointment[]
	loading: boolean
	empty: string
}) {
	return (
		<ReadonlyTable
			loading={loading}
			empty={empty}
			headers={["Title", "ENP", "Status", "Scheduled", "Actions"]}
			rows={rows.map(row => [
				row.title,
				row.enpName,
				<Badge key="status" variant="secondary">
					{appointmentStatusLabel(row.status)}
				</Badge>,
				formatDateTime(row.scheduledAt),
				<RequestActions key="actions">
					<SecretaryReviewFilesButton files={row.files} />
					<SecretaryMessageClientButton
						clientUserId={row.clientUserId}
						sourceLabel={row.title}
						attachments={appointmentComposeAttachments(row)}
					/>
				</RequestActions>,
			])}
		/>
	)
}

function DocumentReviewsTable({
	rows,
	loading,
	empty,
}: {
	rows: SecretaryDocumentReview[]
	loading: boolean
	empty: string
}) {
	return (
		<ReadonlyTable
			loading={loading}
			empty={empty}
			headers={["Title", "ENP", "Status", "Created", "Actions"]}
			rows={rows.map(row => [
				row.title,
				row.enpName,
				<Badge key="status" variant={REVIEW_STATUS_VARIANT[row.status as ReviewRequestStatus]}>
					{reviewStatusLabel(row.status as ReviewRequestStatus)}
				</Badge>,
				formatDateTime(row.createdAt),
				<RequestActions key="actions">
					<SecretaryReviewFilesButton files={row.files} />
					<SecretaryMessageClientButton
						clientUserId={row.clientUserId}
						sourceLabel={row.title}
						attachments={reviewComposeAttachments(row)}
					/>
					{row.status === "pending" ? <SecretarySendQuoteButton reviewId={row.id} /> : null}
				</RequestActions>,
			])}
		/>
	)
}

function QuicksignTable({
	rows,
	loading,
}: {
	rows: SecretaryQuicksignProject[]
	loading: boolean
}) {
	return (
		<ReadonlyTable
			loading={loading}
			empty="No QuickSign projects found."
			headers={["Title", "ENP", "Status", "Signing mode", "Actions"]}
			rows={rows.map(row => [
				row.title,
				row.enpName,
				<Badge key="status" variant="secondary">
					{row.status}
				</Badge>,
				row.signingMode,
				<RequestActions key="actions">
					<SecretaryReviewFilesButton
						files={[
							{
								fileObjectId: row.documentFileObjectId,
								displayName: row.title,
							},
						]}
					/>
					{row.clientUserId ? (
						<SecretaryMessageClientButton
							clientUserId={row.clientUserId}
							sourceLabel={row.title}
							attachments={quicksignComposeAttachments(row)}
						/>
					) : null}
				</RequestActions>,
			])}
		/>
	)
}

function RequestActions({ children }: { children: React.ReactNode }) {
	return <div className="flex flex-wrap items-center gap-2">{children}</div>
}

function SecretaryReviewFilesButton({ files }: { files: SecretaryRequestFile[] }) {
	const target = files[0]
	const [busy, setBusy] = React.useState<"view" | "download" | null>(null)

	if (!target) return null
	const fileObjectId = target.fileObjectId
	const displayName = target.displayName

	async function handleView() {
		setBusy("view")
		try {
			await openReviewFile(fileObjectId)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not open document")
		} finally {
			setBusy(null)
		}
	}

	async function handleDownload() {
		setBusy("download")
		try {
			await downloadReviewFile(fileObjectId, displayName)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not download document")
		} finally {
			setBusy(null)
		}
	}

	return (
		<>
			<Button
				type="button"
				variant="outline"
				size="sm"
				disabled={busy !== null}
				onClick={() => void handleView()}
			>
				<HugeiconsIcon icon={ViewFreeIcons} className="size-3.5" />
				{busy === "view" ? "…" : "Review"}
			</Button>
			<Button
				type="button"
				variant="outline"
				size="sm"
				disabled={busy !== null}
				onClick={() => void handleDownload()}
			>
				<HugeiconsIcon icon={Download04FreeIcons} className="size-3.5" />
				{busy === "download" ? "…" : "Save"}
			</Button>
		</>
	)
}

function SecretarySendQuoteButton({ reviewId }: { reviewId: string }) {
	const [open, setOpen] = React.useState(false)
	const reviewQ = useDocumentReviewRequestQuery(open ? reviewId : undefined)

	React.useEffect(() => {
		if (!open || !reviewQ.error) return
		toast.error(getOrpcMutationErrorMessage(reviewQ.error, "Could not load this review"))
		setOpen(false)
	}, [open, reviewQ.error])

	return (
		<>
			<Button
				type="button"
				size="sm"
				onClick={() => setOpen(true)}
				disabled={open && reviewQ.isFetching}
			>
				{open && reviewQ.isFetching ? "Loading…" : "Send quote"}
			</Button>
			<SendReviewQuoteDialog
				request={reviewQ.data ?? null}
				open={open && Boolean(reviewQ.data)}
				requireAvailabilitySlots
				onOpenChange={next => setOpen(next)}
			/>
		</>
	)
}

function ReadonlyTable({
	headers,
	rows,
	empty,
	loading,
}: {
	headers: string[]
	rows: React.ReactNode[][]
	empty: string
	loading: boolean
}) {
	return (
		<div className="overflow-x-auto rounded-lg border">
			<Table>
				<TableHeader>
					<TableRow className="hover:bg-transparent">
						{headers.map(header => (
							<TableHead key={header}>{header}</TableHead>
						))}
					</TableRow>
				</TableHeader>
				<TableBody>
					{loading ? (
						<TableRow>
							<TableCell
								colSpan={headers.length}
								className="text-muted-foreground py-8 text-center"
							>
								Loading...
							</TableCell>
						</TableRow>
					) : rows.length > 0 ? (
						rows.map((cells, index) => (
							<TableRow key={index}>
								{cells.map((cell, cellIndex) => (
									<TableCell key={cellIndex} className="text-sm">
										{cell}
									</TableCell>
								))}
							</TableRow>
						))
					) : (
						<TableRow>
							<TableCell
								colSpan={headers.length}
								className="text-muted-foreground py-8 text-center"
							>
								{empty}
							</TableCell>
						</TableRow>
					)}
				</TableBody>
			</Table>
		</div>
	)
}
