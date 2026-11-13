"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
	ArrowDown01Icon,
	Download04FreeIcons,
	MoreHorizontalCircle01Icon,
	Search01Icon,
	Tick02Icon,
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

import { ErrorState } from "@/core/components/shared-states"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { ExternalPaymentReviewCard } from "@/features/appointments/components/external-payment-review-card"
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/core/components/ui/command"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Input } from "@/core/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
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
	useSecretaryAppointmentReassignmentsQuery,
	useSecretaryAppointmentsQuery,
	useSecretaryAssignedEnpsQuery,
	useSecretaryCancelledAppointmentsQuery,
	useSecretaryDocumentReviewsQuery,
	useSecretaryQuicksignProjectsQuery,
} from "@/features/secretary/api/secretary.hooks"
import { SecretaryFinalizeCancellationButton } from "@/features/secretary/components/secretary-finalize-cancellation-button"
import { SecretaryMessageClientButton } from "@/features/secretary/components/secretary-message-client-button"
import { SecretaryReassignEnpDialog } from "@/features/secretary/components/secretary-reassign-enp-dialog"
import { SecretaryUploadForClientDialog } from "@/features/secretary/components/secretary-upload-for-client-dialog"
import { secretaryReassignmentDisplay } from "@/features/secretary/lib/reassignment-display"
import { useIsEnterpriseSecretary } from "@/features/secretary/lib/secretary-kind-context"
import { secretaryListQueryUi } from "@/features/secretary/lib/secretary-list-query-ui"
import {
	appointmentStatusLabel,
	ENTERPRISE_SECRETARY_REQUEST_VIEWS,
	isSecretaryUploadsView,
	partitionSecretaryAppointments,
	SECRETARY_ACTIVE_QUICKSIGN_STATUSES,
	SECRETARY_BOOKED_APPOINTMENT_STATUSES,
	SECRETARY_COMPLETED_QUICKSIGN_STATUSES,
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
	cancelled: "No ENP-cancelled appointments need reassignment.",
	reassigned: "No pending or accepted ENP reassignments.",
	appointments: "No booked appointments in this view.",
	quicksign: "No IEN sessions found.",
	completed: "No completed notarizations.",
}

function formatDateTime(value: string): string {
	const d = new Date(value)
	if (Number.isNaN(d.getTime())) return value.slice(0, 16)
	return d.toLocaleString()
}

function reassignmentStatusLabel(status: SecretaryReassignment["proposal"]["status"]): string {
	if (status === "accepted") return "Reassigned"
	if (status === "denied") return "Client denied"
	if (status === "withdrawn") return "Cancelled"
	if (status === "expired") return "Expired"
	return "Awaiting client"
}

function listItems<T>(data: { items?: T[] } | undefined): T[] {
	return data?.items ?? []
}

function pageTotal(data: { total?: number } | undefined): number | undefined {
	return typeof data?.total === "number" ? data.total : undefined
}

export function matchesSearch(row: Record<string, unknown>, query: string): boolean {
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
	const enterprise = useIsEnterpriseSecretary()
	const requestedView = secretaryRequestsViewFromSearch(searchParams)
	const view =
		enterprise && !ENTERPRISE_SECRETARY_REQUEST_VIEWS.has(requestedView)
			? "needs_quote"
			: requestedView
	const requestViews = enterprise
		? SECRETARY_REQUEST_VIEWS.filter(item => ENTERPRISE_SECRETARY_REQUEST_VIEWS.has(item.id))
		: SECRETARY_REQUEST_VIEWS
	const appointmentsWhen = secretaryAppointmentsWhenFromParam(searchParams.get("when"))
	const scopedInput = enpUserId === "all" ? PAGE_INPUT : { ...PAGE_INPUT, enpUserId }
	const enpsQ = useSecretaryAssignedEnpsQuery()
	const needsQuoteQ = useSecretaryDocumentReviewsQuery({ ...scopedInput, status: "pending" })
	const quoteSentQ = useSecretaryDocumentReviewsQuery({
		...scopedInput,
		status: "quote_sent",
	})
	const cancelledQ = useSecretaryCancelledAppointmentsQuery(scopedInput, { enabled: !enterprise })
	const reassignedQ = useSecretaryAppointmentReassignmentsQuery(scopedInput, {
		enabled: view === "reassigned" && !enterprise,
	})
	const appointmentsQ = useSecretaryAppointmentsQuery({
		...scopedInput,
		status: secretaryStatusListParam(SECRETARY_BOOKED_APPOINTMENT_STATUSES),
	})
	const quicksignQ = useSecretaryQuicksignProjectsQuery(
		{ ...scopedInput, status: secretaryStatusListParam(SECRETARY_ACTIVE_QUICKSIGN_STATUSES) },
		{ enabled: view === "quicksign" && !enterprise }
	)
	const completedEndedQ = useSecretaryAppointmentsQuery({
		...scopedInput,
		status: "ended",
		includeInPersonQuicksign: true,
	})
	const completedIenQ = useSecretaryQuicksignProjectsQuery({
		...scopedInput,
		status: secretaryStatusListParam(SECRETARY_COMPLETED_QUICKSIGN_STATUSES),
	})
	const uploadQueries = {
		needs_quote: needsQuoteQ,
		quote_sent: quoteSentQ,
	} as const
	const activeUploadsQ = isSecretaryUploadsView(view) ? uploadQueries[view] : needsQuoteQ
	const activeUploadsUi = secretaryListQueryUi(activeUploadsQ)
	const cancelledUi = secretaryListQueryUi(cancelledQ)
	const reassignedUi = secretaryListQueryUi(reassignedQ)
	const appointmentsUi = secretaryListQueryUi(appointmentsQ)
	const quicksignUi = secretaryListQueryUi(quicksignQ)
	const completedEndedUi = secretaryListQueryUi(completedEndedQ)
	const completedIenUi = secretaryListQueryUi(completedIenQ)
	const reviews = listItems<SecretaryDocumentReview>(
		activeUploadsQ.data as { items?: SecretaryDocumentReview[] } | undefined
	)
	const bookedAppointments = listItems<SecretaryAppointment>(
		appointmentsQ.data as { items?: SecretaryAppointment[] } | undefined
	)
	const cancelledAppointments = listItems<SecretaryCancelledAppointment>(
		cancelledQ.data as { items?: SecretaryCancelledAppointment[] } | undefined
	)
	const appointmentBuckets = partitionSecretaryAppointments(bookedAppointments)
	const appointments = appointmentBuckets[appointmentsWhen]
	const projects = listItems<SecretaryQuicksignProject>(
		quicksignQ.data as { items?: SecretaryQuicksignProject[] } | undefined
	)
	const completedEndedAppointments = listItems<SecretaryAppointment>(
		completedEndedQ.data as { items?: SecretaryAppointment[] } | undefined
	)
	const completedIenSessions = listItems<SecretaryQuicksignProject>(
		completedIenQ.data as { items?: SecretaryQuicksignProject[] } | undefined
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
	const filteredCompletedEnded = completedEndedAppointments.filter(row =>
		matchesSearch(row, searchQuery)
	)
	const filteredCompletedIen = completedIenSessions.filter(row => matchesSearch(row, searchQuery))
	const endedTotal = pageTotal(completedEndedQ.data as { total?: number } | undefined)
	const completedIenTotal = pageTotal(completedIenQ.data as { total?: number } | undefined)
	const completedTotal =
		typeof endedTotal === "number" || typeof completedIenTotal === "number"
			? (endedTotal ?? 0) + (completedIenTotal ?? 0)
			: undefined
	const viewCounts: Partial<Record<SecretaryRequestsView, number | undefined>> = {
		needs_quote: pageTotal(needsQuoteQ.data as { total?: number } | undefined),
		quote_sent: pageTotal(quoteSentQ.data as { total?: number } | undefined),
		cancelled: pageTotal(cancelledQ.data as { total?: number } | undefined),
		reassigned: pageTotal(reassignedQ.data as { total?: number } | undefined),
		appointments: pageTotal(appointmentsQ.data as { total?: number } | undefined),
		completed: completedTotal,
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
		<div className="mx-auto w-full max-w-[1440px] space-y-5">
			{enterprise ? null : (
				<div className="grid gap-3 md:grid-cols-3">
					<QueueSummary
						label="Cancelled"
						value={pageTotal(cancelledQ.data) ?? 0}
						helper="All time"
						loading={cancelledQ.isPending}
					/>
					<QueueSummary
						label="Needs Reassignment"
						value={needsReassignmentCount}
						helper="Ready to assign"
						loading={cancelledQ.isPending}
					/>
					<QueueSummary
						label="Awaiting Client"
						value={awaitingClientCount}
						helper="Pending confirmation"
						loading={cancelledQ.isPending}
					/>
				</div>
			)}

			<div className="flex flex-col gap-3">
				<div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
					<div className="relative min-w-0 flex-1 sm:min-w-[16rem]">
						<label htmlFor="secretary-requests-search" className="sr-only">
							Search
						</label>
						<HugeiconsIcon
							icon={Search01Icon}
							className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
							strokeWidth={2}
						/>
						<Input
							id="secretary-requests-search"
							value={searchQuery}
							onChange={event => setSearchQuery(event.target.value)}
							placeholder="Search title, client, or ENP..."
							className="border-border/80 bg-card h-10 rounded-xl pl-9"
						/>
					</div>

					<div className="w-full sm:w-56 sm:shrink-0">
						<EnpFilter
							enps={enpsQ.data ?? []}
							value={enpUserId}
							loading={enpsQ.isPending}
							onValueChange={setEnpUserId}
						/>
					</div>

					<div className="flex flex-wrap items-center gap-2">
						<Button
							type="button"
							variant="outline"
							size="lg"
							className="bg-background/70 h-10 shrink-0 rounded-xl"
							onClick={() => {
								setEnpUserId("all")
								setSearchQuery("")
							}}
						>
							Reset
						</Button>
						{view === "needs_quote" && !enterprise ? <SecretaryUploadForClientDialog /> : null}
					</div>
				</div>

				<nav
					className="border-border/80 bg-card hidden gap-0.5 overflow-x-auto rounded-xl border p-1 backdrop-blur-sm md:flex"
					aria-label="Request views"
				>
					{requestViews.map(item => {
						const selected = view === item.id
						const count = viewCounts[item.id]
						return (
							<button
								key={item.id}
								type="button"
								aria-current={selected ? "page" : undefined}
								className={cn(
									"flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm whitespace-nowrap transition-colors",
									selected
										? "bg-card text-foreground font-medium shadow-sm"
										: "text-muted-foreground hover:bg-background/70 hover:text-foreground"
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
											"rounded-full px-1.5 py-0.5 text-[0.6875rem] leading-none tabular-nums",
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

				<div className="md:hidden">
					<label htmlFor="secretary-request-view" className="sr-only">
						Request view
					</label>
					<Select
						value={view}
						onValueChange={value => {
							const nextView = requestViews.find(item => item.id === value)?.id
							if (nextView) replaceView({ view: nextView, appointmentsWhen })
						}}
					>
						<SelectTrigger
							id="secretary-request-view"
							className="border-border/80 bg-card h-10 w-full rounded-xl"
							aria-label="Request view"
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{requestViews.map(item => (
								<SelectItem key={item.id} value={item.id}>
									{item.label}
									{typeof viewCounts[item.id] === "number" ? ` (${viewCounts[item.id]})` : ""}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</div>

			{view === "appointments" ? (
				<div className="flex justify-end">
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
							className="h-9 w-full min-w-44 rounded-xl sm:w-48"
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

			{isSecretaryUploadsView(view) ? (
				<DocumentReviewsTable
					rows={filteredReviews}
					loading={activeUploadsUi.loading}
					error={activeUploadsUi.error}
					onRetry={activeUploadsUi.onRetry}
					empty={EMPTY_COPY[view]}
				/>
			) : null}
			{view === "cancelled" ? (
				<CancelledAppointmentsTable
					rows={filteredCancelledAppointments}
					loading={cancelledUi.loading}
					error={cancelledUi.error}
					onRetry={cancelledUi.onRetry}
					empty={EMPTY_COPY.cancelled}
				/>
			) : null}
			{view === "reassigned" ? (
				<ReassignmentsTable
					rows={filteredReassignmentRows}
					loading={reassignedUi.loading}
					error={reassignedUi.error}
					onRetry={reassignedUi.onRetry}
					empty={EMPTY_COPY.reassigned}
				/>
			) : null}
			{view === "appointments" ? (
				<AppointmentsTable
					rows={filteredAppointments}
					loading={appointmentsUi.loading}
					error={appointmentsUi.error}
					onRetry={appointmentsUi.onRetry}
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
				<QuicksignTable
					rows={filteredProjects}
					loading={quicksignUi.loading}
					error={quicksignUi.error}
					onRetry={quicksignUi.onRetry}
				/>
			) : null}
			{view === "completed" ? (
				<div className="space-y-5">
					<section className="space-y-3">
						<div>
							<h3 className="font-semibold">Ended appointments</h3>
							<p className="text-muted-foreground text-sm">
								REN and meeting notarizations that have finished.
							</p>
						</div>
						<AppointmentsTable
							rows={filteredCompletedEnded}
							loading={completedEndedUi.loading}
							error={completedEndedUi.error}
							onRetry={completedEndedUi.onRetry}
							empty="No ended appointments."
						/>
					</section>
					<section className="space-y-3">
						<div>
							<h3 className="font-semibold">Completed IEN sessions</h3>
							<p className="text-muted-foreground text-sm">
								In-person electronic notarizations that are fully completed.
							</p>
						</div>
						<QuicksignTable
							rows={filteredCompletedIen}
							loading={completedIenUi.loading}
							error={completedIenUi.error}
							onRetry={completedIenUi.onRetry}
							empty="No completed IEN sessions."
						/>
					</section>
				</div>
			) : null}
		</div>
	)
}

function QueueSummary({
	label,
	value,
	helper,
	loading,
}: {
	label: string
	value: number
	helper: string
	loading: boolean
}) {
	return (
		<Card className="border-border/70 bg-card rounded-2xl backdrop-blur-sm">
			<CardContent className="p-4 sm:p-5">
				<p className="text-muted-foreground text-[0.6875rem] font-medium tracking-wide uppercase">
					{label}
				</p>
				<div className="mt-1 flex items-baseline gap-2">
					{loading ? (
						<>
							<Skeleton className="h-9 w-14" />
							<Skeleton className="h-4 w-24" />
						</>
					) : (
						<>
							<p className="text-3xl leading-none font-semibold tabular-nums">{value}</p>
							<p className="text-muted-foreground truncate text-sm">{helper}</p>
						</>
					)}
				</div>
			</CardContent>
		</Card>
	)
}

export function EnpFilter({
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
		<div ref={rootRef}>
			<label className="sr-only">ENP</label>
			<div ref={triggerRef}>
				<Button
					type="button"
					variant="outline"
					size="lg"
					className="border-border/80 bg-card h-10 w-full justify-between gap-3 rounded-xl px-3 active:translate-y-0"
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

export function CancelledAppointmentsTable({
	rows,
	loading,
	empty,
	error,
	onRetry,
}: {
	rows: SecretaryCancelledAppointment[]
	loading: boolean
	empty: string
	error?: boolean
	onRetry?: () => void
}) {
	return (
		<RequestCardList
			loading={loading}
			error={error}
			onRetry={onRetry}
			empty={empty}
			headers={["Appointment", "Cancelled By", "Price", "Reassignment", "Actions"]}
			rows={rows.map(row => {
				const reassignment = secretaryReassignmentDisplay(row)
				const price = row.releasedPaymentCreditPhp ?? row.quoteTotalPhp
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
					<div key="price" className="min-w-32">
						<p className="text-sm font-semibold tabular-nums">{formatPhp(price)}</p>
					</div>,
					<div key="reassignment" className="min-w-0 space-y-1">
						<Badge variant={reassignment.badgeVariant}>{reassignment.label}</Badge>
						{reassignment.enpName ? (
							<p className="text-muted-foreground max-w-48 truncate text-xs">
								Assigned to {reassignment.enpName}
							</p>
						) : null}
					</div>,
					<SecretaryCancelledAppointmentActions key="actions" appointment={row} />,
				]
			})}
		/>
	)
}

function SecretaryCancelledAppointmentActions({
	appointment,
}: {
	appointment: SecretaryCancelledAppointment
}) {
	const reassignment = secretaryReassignmentDisplay(appointment)

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button
						type="button"
						variant="outline"
						size="icon"
						className="size-8 rounded-lg"
						aria-label={`Open actions for ${appointment.title}`}
					/>
				}
			>
				<HugeiconsIcon icon={MoreHorizontalCircle01Icon} className="size-4" strokeWidth={2} />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-52">
				<SecretaryReviewFilesButton files={appointment.files} menuItem />
				<SecretaryMessageClientButton
					clientUserId={appointment.clientUserId}
					sourceLabel={appointment.title}
					attachments={appointmentComposeAttachments(appointment)}
					menuItem
				/>
				{appointment.reassignmentClosedAt ? null : reassignment.assigned ? null : (
					<SecretaryReassignEnpDialog appointment={appointment} menuItem />
				)}
				{appointment.reassignmentClosedAt ? null : (
					<SecretaryFinalizeCancellationButton appointment={appointment} menuItem />
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	)
}

export function ReassignmentsTable({
	rows,
	loading,
	empty,
	error,
	onRetry,
}: {
	rows: SecretaryReassignment[]
	loading: boolean
	empty: string
	error?: boolean
	onRetry?: () => void
}) {
	return (
		<RequestCardList
			loading={loading}
			error={error}
			onRetry={onRetry}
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
					{reassignmentStatusLabel(row.proposal.status)}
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
						{row.proposal.status === "accepted"
							? "Replacement unavailable"
							: row.proposal.status === "denied"
								? "Client declined the ENP change"
								: row.proposal.status === "withdrawn"
									? "Cancelled without reassignment"
									: "Pending client decision"}
					</span>
				),
			])}
		/>
	)
}

export function AppointmentsTable({
	rows,
	loading,
	empty,
	error,
	onRetry,
}: {
	rows: SecretaryAppointment[]
	loading: boolean
	empty: string
	error?: boolean
	onRetry?: () => void
}) {
	const enterprise = useIsEnterpriseSecretary()
	return (
		<RequestCardList
			loading={loading}
			error={error}
			onRetry={onRetry}
			empty={empty}
			headers={["Title", "ENP", "Status", "Scheduled", "Actions"]}
			rows={rows.map(row => [
				row.title,
				row.enpName,
				<Badge key="status" variant="secondary">
					{appointmentStatusLabel(row.status)}
				</Badge>,
				formatDateTime(row.scheduledAt),
				enterprise ? (
					<ViewOnlyLabel key="actions" />
				) : (
					<RequestActions key="actions">
						{row.status === "in_session" || row.status === "confirmed" ? (
							<Link
								href={`/secretary/appointments/${row.id}/signing` as Route}
								className={cn(buttonVariants({ variant: "default", size: "sm" }))}
							>
								Signers & plot
							</Link>
						) : null}
						<SecretaryReviewFilesButton files={row.files} />
						<SecretaryMessageClientButton
							clientUserId={row.clientUserId}
							sourceLabel={row.title}
							attachments={appointmentComposeAttachments(row)}
						/>
					</RequestActions>
				),
			])}
		/>
	)
}

function ViewOnlyLabel() {
	return <span className="text-muted-foreground text-xs">View only</span>
}

function SecretarySendQuoteButton({ request }: { request: SecretaryDocumentReview }) {
	const [open, setOpen] = React.useState(false)
	const detailQ = useDocumentReviewRequestQuery(open ? request.id : undefined)

	return (
		<>
			<Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
				Send quote
			</Button>
			<SendReviewQuoteDialog
				request={detailQ.data ?? null}
				open={open}
				onOpenChange={setOpen}
				onSent={() => setOpen(false)}
			/>
		</>
	)
}

function SecretaryReviewPaymentButton({
	appointmentId,
	title,
}: {
	appointmentId: string
	title: string
}) {
	const [open, setOpen] = React.useState(false)

	return (
		<>
			<Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
				Review payment
			</Button>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Review payment</DialogTitle>
						<DialogDescription>
							Confirm or reject the client&apos;s proof for {title}.
						</DialogDescription>
					</DialogHeader>
					<ExternalPaymentReviewCard appointmentId={appointmentId} enabled={open} />
				</DialogContent>
			</Dialog>
		</>
	)
}

export function DocumentReviewsTable({
	rows,
	loading,
	empty,
	error,
	onRetry,
}: {
	rows: SecretaryDocumentReview[]
	loading: boolean
	empty: string
	error?: boolean
	onRetry?: () => void
}) {
	const enterprise = useIsEnterpriseSecretary()
	return (
		<RequestCardList
			loading={loading}
			error={error}
			onRetry={onRetry}
			empty={empty}
			headers={["Title", "ENP", "Status", "Created", "Actions"]}
			rows={rows.map(row => [
				row.title,
				row.enpName,
				<Badge key="status" variant={REVIEW_STATUS_VARIANT[row.status as ReviewRequestStatus]}>
					{reviewStatusLabel(row.status as ReviewRequestStatus)}
				</Badge>,
				formatDateTime(row.createdAt),
				enterprise ? (
					<ViewOnlyLabel key="actions" />
				) : (
					<RequestActions key="actions">
						<SecretaryReviewFilesButton files={row.files} />
						{/* Once a quote is out (from the ENP or this secretary), only payment/cancel
						    flows remain — mirrors the ENP side, which also only quotes at "pending". */}
						{row.status === "pending" ? <SecretarySendQuoteButton request={row} /> : null}
						{row.status === "quote_sent" && row.quoteAppointmentId ? (
							<SecretaryReviewPaymentButton
								appointmentId={row.quoteAppointmentId}
								title={row.title}
							/>
						) : null}
						<SecretaryMessageClientButton
							clientUserId={row.clientUserId}
							sourceLabel={row.title}
							attachments={reviewComposeAttachments(row)}
						/>
					</RequestActions>
				),
			])}
		/>
	)
}

export function QuicksignTable({
	rows,
	loading,
	error,
	onRetry,
	empty = "No QuickSign projects found.",
}: {
	rows: SecretaryQuicksignProject[]
	loading: boolean
	error?: boolean
	onRetry?: () => void
	empty?: string
}) {
	return (
		<RequestCardList
			loading={loading}
			error={error}
			onRetry={onRetry}
			empty={empty}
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

function SecretaryReviewFilesButton({
	files,
	menuItem = false,
}: {
	files: SecretaryRequestFile[]
	menuItem?: boolean
}) {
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

	if (menuItem) {
		return (
			<>
				<DropdownMenuItem disabled={busy !== null} onClick={() => void handleView()}>
					<HugeiconsIcon icon={ViewFreeIcons} className="size-4" />
					{busy === "view" ? "Opening…" : "Review document"}
				</DropdownMenuItem>
				<DropdownMenuItem disabled={busy !== null} onClick={() => void handleDownload()}>
					<HugeiconsIcon icon={Download04FreeIcons} className="size-4" />
					{busy === "download" ? "Saving…" : "Save document"}
				</DropdownMenuItem>
			</>
		)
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

function RequestCardList({
	headers,
	rows,
	empty,
	loading,
	error,
	onRetry,
}: {
	headers: string[]
	rows: React.ReactNode[][]
	empty: string
	loading: boolean
	error?: boolean
	onRetry?: () => void
}) {
	if (loading) {
		return (
			<div className="space-y-2.5" aria-label={`${headers[0]} list`} aria-busy="true">
				{Array.from({ length: 3 }, (_, index) => (
					<RequestCardSkeleton key={index} />
				))}
			</div>
		)
	}

	if (error) {
		return (
			<ErrorState
				message="Could not load requests."
				onRetry={onRetry}
				className="rounded-xl border border-dashed py-10"
			/>
		)
	}

	if (rows.length === 0) {
		return (
			<div className="text-muted-foreground rounded-xl border border-dashed py-10 text-center text-sm">
				{empty}
			</div>
		)
	}

	return (
		<div className="space-y-2.5" aria-label={`${headers[0]} list`}>
			{rows.map((cells, index) => {
				const primary = cells[0]
				const actions = cells[cells.length - 1]
				const details = cells.slice(1, -1)

				return (
					<article
						key={index}
						className="border-border/70 bg-card hover:border-primary/30 rounded-2xl border transition-colors"
					>
						<div className="flex items-start gap-3 p-3 sm:gap-3.5 sm:p-4">
							<div className="bg-primary/10 text-primary flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums sm:size-8">
								{String(index + 1).padStart(2, "0")}
							</div>
							<div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
								<div className="min-w-0 space-y-2">
									<div className="text-sm font-medium wrap-break-word">{primary}</div>
									{details.length > 0 ? (
										<dl className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
											{details.map((cell, detailIndex) => (
												<div
													key={detailIndex}
													className="flex min-w-0 items-center gap-1.5 text-sm"
												>
													<dt className="text-muted-foreground text-[0.625rem] font-medium tracking-wide uppercase">
														{headers[detailIndex + 1]}
													</dt>
													<dd className="text-foreground/90 min-w-0">{cell}</dd>
												</div>
											))}
										</dl>
									) : null}
								</div>
								<div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
									{actions}
								</div>
							</div>
						</div>
					</article>
				)
			})}
		</div>
	)
}

function RequestCardSkeleton() {
	return (
		<article className="border-border/70 bg-card rounded-2xl border" aria-hidden="true">
			<div className="flex items-start gap-3 p-3 sm:gap-3.5 sm:p-4">
				<Skeleton className="size-7 shrink-0 rounded-full sm:size-8" />
				<div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
					<div className="min-w-0 flex-1 space-y-2">
						<Skeleton className="h-5 w-48 max-w-full" />
						<div className="flex flex-wrap gap-3">
							<Skeleton className="h-4 w-36" />
							<Skeleton className="h-4 w-24" />
							<Skeleton className="h-4 w-32" />
						</div>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						<Skeleton className="h-8 w-16" />
						<Skeleton className="h-8 w-16" />
						<Skeleton className="h-8 w-24" />
					</div>
				</div>
			</div>
		</article>
	)
}
