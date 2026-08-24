"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Download04FreeIcons, ViewFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type {
	SecretaryAppointment,
	SecretaryDocumentReview,
	SecretaryQuicksignProject,
	SecretaryRequestFile,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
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
import { cn } from "@/core/lib/utils"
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
	useSecretaryDocumentReviewsQuery,
	useSecretaryQuicksignProjectsQuery,
} from "@/features/secretary/api/secretary.hooks"
import { SecretaryMessageClientButton } from "@/features/secretary/components/secretary-message-client-button"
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
	appointments: "No booked appointments in this view.",
	quicksign: "No QuickSign projects found.",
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

export function SecretaryRequestsContent() {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const [enpUserId, setEnpUserId] = React.useState("all")
	const view = secretaryRequestsViewFromSearch(searchParams)
	const appointmentsWhen = secretaryAppointmentsWhenFromParam(searchParams.get("when"))
	const scopedInput = enpUserId === "all" ? PAGE_INPUT : { ...PAGE_INPUT, enpUserId }
	const enpsQ = useSecretaryAssignedEnpsQuery()
	const needsQuoteQ = useSecretaryDocumentReviewsQuery({ ...scopedInput, status: "pending" })
	const quoteSentQ = useSecretaryDocumentReviewsQuery({
		...scopedInput,
		status: "quote_sent",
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
	const [nowMs] = React.useState(() => Date.now())
	const appointmentBuckets = partitionSecretaryAppointments(bookedAppointments, nowMs)
	const appointments = appointmentBuckets[appointmentsWhen]
	const projects = listItems<SecretaryQuicksignProject>(
		quicksignQ.data as { items?: SecretaryQuicksignProject[] } | undefined
	)
	const viewCounts: Partial<Record<SecretaryRequestsView, number | undefined>> = {
		needs_quote: pageTotal(needsQuoteQ.data as { total?: number } | undefined),
		quote_sent: pageTotal(quoteSentQ.data as { total?: number } | undefined),
		closed: pageTotal(closedUploadsQ.data as { total?: number } | undefined),
	}

	function replaceView(next: {
		view: SecretaryRequestsView
		appointmentsWhen: SecretaryAppointmentsWhen
	}) {
		const qs = secretaryRequestsSearchParams(next).toString()
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
	}

	return (
		<Card>
			<CardContent className="space-y-4 pt-4">
				<div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
					<nav className="flex flex-wrap gap-1 border-b sm:flex-1" aria-label="Request views">
						{SECRETARY_REQUEST_VIEWS.map(item => {
							const selected = view === item.id
							const count = viewCounts[item.id]
							return (
								<button
									key={item.id}
									type="button"
									aria-current={selected ? "page" : undefined}
									className={cn(
										"-mb-px shrink-0 border-b-2 px-3 py-2 text-sm transition-colors",
										selected
											? "border-foreground text-foreground font-medium"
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
										<span className="text-muted-foreground ml-1.5 tabular-nums">{count}</span>
									) : null}
								</button>
							)
						})}
					</nav>
					<div className="flex flex-wrap items-center gap-2">
						{view === "appointments" ? (
							<Select
								value={appointmentsWhen}
								onValueChange={value =>
									replaceView({
										view: "appointments",
										appointmentsWhen: secretaryAppointmentsWhenFromParam(value),
									})
								}
							>
								<SelectTrigger className="w-40 [&_svg]:hidden" aria-label="Appointment timing">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="upcoming">Upcoming</SelectItem>
									<SelectItem value="in_session">In session</SelectItem>
									<SelectItem value="past">Past</SelectItem>
								</SelectContent>
							</Select>
						) : null}
						<Select value={enpUserId} onValueChange={value => setEnpUserId(value ?? "all")}>
							<SelectTrigger className="w-56 [&_svg]:hidden" aria-label="Assigned ENP">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all">All assigned ENPs</SelectItem>
								{(enpsQ.data ?? []).map(enp => (
									<SelectItem key={enp.id} value={enp.id}>
										{enp.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				</div>

				{isSecretaryUploadsView(view) ? (
					<DocumentReviewsTable
						rows={reviews}
						loading={activeUploadsQ.isPending}
						empty={EMPTY_COPY[view]}
					/>
				) : null}
				{view === "appointments" ? (
					<AppointmentsTable
						rows={appointments}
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
					<QuicksignTable rows={projects} loading={quicksignQ.isPending} />
				) : null}
			</CardContent>
		</Card>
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
