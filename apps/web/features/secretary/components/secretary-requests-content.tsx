"use client"

import * as React from "react"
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
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useDocumentReviewRequestQuery } from "@/features/document-review/api/document-review.hooks"
import { SendReviewQuoteDialog } from "@/features/document-review/components/send-review-quote-dialog"
import {
	downloadReviewFile,
	openReviewFile,
} from "@/features/document-review/lib/review-file-actions"
import {
	useSecretaryAppointmentsQuery,
	useSecretaryAssignedEnpsQuery,
	useSecretaryDocumentReviewsQuery,
	useSecretaryQuicksignProjectsQuery,
} from "@/features/secretary/api/secretary.hooks"
import { SecretaryMessageClientButton } from "@/features/secretary/components/secretary-message-client-button"

const PAGE_INPUT = { limit: 25, offset: 0 }

function formatDateTime(value: string): string {
	const d = new Date(value)
	if (Number.isNaN(d.getTime())) return value.slice(0, 16)
	return d.toLocaleString()
}

export function SecretaryRequestsContent() {
	const [enpUserId, setEnpUserId] = React.useState("all")
	const scopedInput = enpUserId === "all" ? PAGE_INPUT : { ...PAGE_INPUT, enpUserId }
	const enpsQ = useSecretaryAssignedEnpsQuery()
	const appointmentsQ = useSecretaryAppointmentsQuery(scopedInput)
	const reviewsQ = useSecretaryDocumentReviewsQuery(scopedInput)
	const quicksignQ = useSecretaryQuicksignProjectsQuery(scopedInput)
	const appointments =
		(appointmentsQ.data as { items?: SecretaryAppointment[] } | undefined)?.items ?? []
	const reviews = (reviewsQ.data as { items?: SecretaryDocumentReview[] } | undefined)?.items ?? []
	const projects =
		(quicksignQ.data as { items?: SecretaryQuicksignProject[] } | undefined)?.items ?? []

	return (
		<Card>
			<CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
				<CardTitle>Requests</CardTitle>
				<Select value={enpUserId} onValueChange={value => setEnpUserId(value ?? "all")}>
					<SelectTrigger className="w-56">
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
			</CardHeader>
			<CardContent>
				<Tabs defaultValue="appointments" className="space-y-4">
					<TabsList>
						<TabsTrigger value="appointments">Appointments</TabsTrigger>
						<TabsTrigger value="reviews">Document reviews</TabsTrigger>
						<TabsTrigger value="quicksign">QuickSign</TabsTrigger>
					</TabsList>
					<TabsContent value="appointments">
						<AppointmentsTable rows={appointments} loading={appointmentsQ.isPending} />
					</TabsContent>
					<TabsContent value="reviews">
						<DocumentReviewsTable rows={reviews} loading={reviewsQ.isPending} />
					</TabsContent>
					<TabsContent value="quicksign">
						<QuicksignTable rows={projects} loading={quicksignQ.isPending} />
					</TabsContent>
				</Tabs>
			</CardContent>
		</Card>
	)
}

function AppointmentsTable({ rows, loading }: { rows: SecretaryAppointment[]; loading: boolean }) {
	return (
		<ReadonlyTable
			loading={loading}
			empty="No appointments found."
			headers={["Title", "ENP", "Status", "Scheduled", "Actions"]}
			rows={rows.map(row => [
				row.title,
				row.enpName,
				<Badge key="status" variant="secondary">
					{row.status}
				</Badge>,
				formatDateTime(row.scheduledAt),
				<RequestActions key="actions">
					<SecretaryReviewFilesButton files={row.files} />
					<SecretaryMessageClientButton
						clientUserId={row.clientUserId}
						sourceLabel={row.title}
						attachments={row.files}
					/>
				</RequestActions>,
			])}
		/>
	)
}

function DocumentReviewsTable({
	rows,
	loading,
}: {
	rows: SecretaryDocumentReview[]
	loading: boolean
}) {
	return (
		<ReadonlyTable
			loading={loading}
			empty="No document reviews found."
			headers={["Title", "ENP", "Status", "Created", "Actions"]}
			rows={rows.map(row => [
				row.title,
				row.enpName,
				<Badge key="status" variant="secondary">
					{row.status}
				</Badge>,
				formatDateTime(row.createdAt),
				<RequestActions key="actions">
					<SecretaryReviewFilesButton files={row.files} />
					<SecretaryMessageClientButton
						clientUserId={row.clientUserId}
						sourceLabel={row.title}
						attachments={row.files}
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
							attachments={[
								{
									fileObjectId: row.documentFileObjectId,
									displayName: row.title,
								},
							]}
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
