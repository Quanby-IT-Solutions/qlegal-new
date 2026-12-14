"use client"

import * as React from "react"

import type { NotarizationUploadRow, NotarizationUploadStage } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { cn } from "@/core/lib/utils"
import {
	NOTARIZATION_UPLOADS_REFRESH_MS,
	useNotarizationUploadsQuery,
} from "@/features/admin/api/admin-notarization-logs.hooks"
import {
	appointmentStatusLabel,
	approvedPathLabel,
	drrStatusLabel,
	formatManilaDateTime,
	paymentChannelLabel,
	quicksignStatusLabel,
	signingStatusLabel,
	UPLOAD_PROGRESS_STEPS,
	UPLOAD_STAGE_OPTIONS,
	uploadStageLabel,
	uploadStageStep,
} from "@/features/admin/lib/notarization-log-labels"
import { formatRangeLabel } from "@/features/admin/lib/notarization-log-range"

const PAGE_SIZE = 25

function stageVariant(
	stage: NotarizationUploadStage
): "default" | "secondary" | "destructive" | "outline" {
	if (stage === "notarized") return "default"
	if (stage === "cancelled") return "destructive"
	if (stage === "in_session") return "secondary"
	return "outline"
}

function StageProgress({ row }: { row: NotarizationUploadRow }) {
	const step = uploadStageStep(row.stage)
	const label = uploadStageLabel(row.stage, row.appointmentPurpose)
	return (
		<div className="flex min-w-40 flex-col gap-1.5">
			<Badge variant={stageVariant(row.stage)} className="w-fit">
				{row.stage === "in_session" ? (
					<span aria-hidden className="bg-primary mr-1 size-1.5 animate-pulse rounded-full" />
				) : null}
				{label}
			</Badge>
			<div
				role="img"
				aria-label={
					row.stage === "cancelled"
						? "Cancelled before notarization"
						: `Step ${step} of ${UPLOAD_PROGRESS_STEPS.length}: ${label}`
				}
				className="flex gap-0.5"
			>
				{UPLOAD_PROGRESS_STEPS.map((stage, index) => (
					<span
						key={stage}
						className={cn(
							"h-1.5 flex-1 rounded-full",
							row.stage === "cancelled"
								? "bg-destructive/25"
								: index < step
									? "bg-primary"
									: "bg-muted"
						)}
					/>
				))}
			</div>
		</div>
	)
}

function DetailItem({ label, value }: { label: string; value: string }) {
	return (
		<div className="flex gap-2 text-xs">
			<span className="text-muted-foreground min-w-28 shrink-0">{label}</span>
			<span className="font-medium">{value}</span>
		</div>
	)
}

function UploadDetailPanel({ row }: { row: NotarizationUploadRow }) {
	const hasCancellation = row.stage === "cancelled"
	return (
		<div className="bg-muted/50 grid gap-x-8 gap-y-1 rounded-md px-4 py-3 sm:grid-cols-2 lg:grid-cols-3">
			<DetailItem label="Request status" value={drrStatusLabel(row.drrStatus)} />
			<DetailItem label="Appointment" value={appointmentStatusLabel(row.appointmentStatus)} />
			<DetailItem label="Path" value={approvedPathLabel(row.approvedPath)} />
			{row.approvedPath === "quicksign" ? (
				<DetailItem label="QuickSign" value={quicksignStatusLabel(row.quicksignStatus)} />
			) : row.appointmentStatus ? (
				<DetailItem label="ENB signing" value={signingStatusLabel(row.signingStatus)} />
			) : null}
			<DetailItem label="Payment" value={paymentChannelLabel(row.paymentChannel)} />
			{row.appointmentId ? <DetailItem label="Appointment ID" value={row.appointmentId} /> : null}
			<DetailItem
				label="Quote sent"
				value={row.quoteSentAt ? formatManilaDateTime(row.quoteSentAt) : "—"}
			/>
			<DetailItem
				label="Responded"
				value={row.respondedAt ? formatManilaDateTime(row.respondedAt) : "—"}
			/>
			{hasCancellation ? (
				<>
					<DetailItem
						label="Cancelled by"
						value={
							row.cancelledBy
								? row.cancelledBy.charAt(0).toUpperCase() + row.cancelledBy.slice(1)
								: "—"
						}
					/>
					<DetailItem label="Reason" value={row.cancelReason || "—"} />
				</>
			) : null}
		</div>
	)
}

function LiveIndicator({ updatedAt, fetching }: { updatedAt: number; fetching: boolean }) {
	return (
		<p className="text-muted-foreground flex items-center gap-2 text-xs" aria-live="polite">
			<span className="relative flex size-2">
				<span
					aria-hidden
					className={cn(
						"bg-primary absolute inline-flex size-full rounded-full opacity-60",
						fetching && "animate-ping"
					)}
				/>
				<span className="bg-primary relative inline-flex size-2 rounded-full" />
			</span>
			Live · updates every {NOTARIZATION_UPLOADS_REFRESH_MS / 1000}s
			{updatedAt ? ` · ${formatManilaDateTime(new Date(updatedAt).toISOString())}` : ""}
		</p>
	)
}

/**
 * Uploaded documents with activity in the period and how far each is toward notarization:
 * awaiting notary → under review → quote sent → approved → being notarized → notarized.
 */
export function AdminNotarizationUploadProgress({
	from,
	to,
	q,
	enpUserId,
	embedded = false,
}: {
	from: string
	to: string
	q?: string
	enpUserId?: string
	/** When true, render without the outer Card (for use inside Entries tabs). */
	embedded?: boolean
}) {
	const [stage, setStage] = React.useState<NotarizationUploadStage | undefined>()
	const [offset, setOffset] = React.useState(0)
	const [expandedIds, setExpandedIds] = React.useState<Set<string>>(new Set())
	const hideNotary = Boolean(enpUserId)
	const colSpan = hideNotary ? 4 : 5

	React.useEffect(() => {
		setOffset(0)
	}, [from, to, q, enpUserId])

	const uploads = useNotarizationUploadsQuery({
		from,
		to,
		q: q || undefined,
		enpUserId,
		stage,
		limit: PAGE_SIZE,
		offset,
	})
	const data = uploads.data
	const allCount = data ? Object.values(data.stageCounts).reduce((sum, n) => sum + n, 0) : 0
	const pageStart = data && data.total > 0 ? data.offset + 1 : 0
	const pageEnd = data ? Math.min(data.offset + data.rows.length, data.total) : 0

	function selectStage(next: NotarizationUploadStage | undefined) {
		setStage(current => (current === next ? undefined : next))
		setOffset(0)
		setExpandedIds(new Set())
	}

	function toggleExpanded(id: string) {
		setExpandedIds(prev => {
			const next = new Set(prev)
			if (next.has(id)) next.delete(id)
			else next.add(id)
			return next
		})
	}

	const body = (
		<div className="space-y-4">
			<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
				<div role="group" aria-label="Filter by stage" className="flex flex-wrap gap-2">
					<Button
						type="button"
						size="sm"
						variant={stage === undefined ? "default" : "outline"}
						aria-pressed={stage === undefined}
						onClick={() => selectStage(undefined)}
					>
						All
						<span className="tabular-nums opacity-80">{allCount.toLocaleString()}</span>
					</Button>
					{UPLOAD_STAGE_OPTIONS.map(([value, label]) => (
						<Button
							key={value}
							type="button"
							size="sm"
							variant={stage === value ? "default" : "outline"}
							aria-pressed={stage === value}
							onClick={() => selectStage(value)}
						>
							{label}
							<span className="tabular-nums opacity-80">
								{(data?.stageCounts[value] ?? 0).toLocaleString()}
							</span>
						</Button>
					))}
				</div>
				<div className="flex flex-col items-start gap-1 sm:items-end">
					<p className="text-muted-foreground text-xs">
						Period (latest event) · {formatRangeLabel(from, to)}
					</p>
					<LiveIndicator updatedAt={uploads.dataUpdatedAt} fetching={uploads.isFetching} />
				</div>
			</div>

			{uploads.isError ? (
				<p className="text-destructive text-sm">
					Could not load upload progress.{" "}
					<button type="button" className="underline" onClick={() => void uploads.refetch()}>
						Try again
					</button>
				</p>
			) : null}

			<div className="overflow-x-auto">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Document</TableHead>
							{hideNotary ? null : <TableHead>Notary</TableHead>}
							<TableHead>Progress</TableHead>
							<TableHead>Scheduled</TableHead>
							<TableHead>Latest event</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{uploads.isLoading ? (
							<TableRow>
								<TableCell colSpan={colSpan} className="text-muted-foreground py-8 text-center">
									Loading uploads…
								</TableCell>
							</TableRow>
						) : !data || data.rows.length === 0 ? (
							<TableRow>
								<TableCell colSpan={colSpan} className="text-muted-foreground py-8 text-center">
									{stage
										? `No uploads at “${uploadStageLabel(stage)}” in this period.`
										: "No uploaded documents with a latest event in this period."}
								</TableCell>
							</TableRow>
						) : (
							data.rows.map(row => (
								<React.Fragment key={row.id}>
									<TableRow
										className="hover:bg-muted/50 cursor-pointer"
										onClick={() => toggleExpanded(row.id)}
										title="Click to see detailed status"
									>
										<TableCell className="max-w-72">
											<p className="truncate font-medium" title={row.title}>
												{row.title}
											</p>
											<p
												className="text-muted-foreground truncate text-xs"
												title={row.clientEmail}
											>
												{row.clientName}
												{row.appointmentPurpose === "consultation" ? " · Consultation" : ""}
											</p>
										</TableCell>
										{hideNotary ? null : (
											<TableCell className="whitespace-nowrap">
												{row.enpName ?? (
													<span className="text-muted-foreground">Not assigned</span>
												)}
											</TableCell>
										)}
										<TableCell>
											<StageProgress row={row} />
										</TableCell>
										<TableCell className="text-muted-foreground text-sm whitespace-nowrap">
											{row.scheduledAt ? formatManilaDateTime(row.scheduledAt) : "—"}
										</TableCell>
										<TableCell className="text-sm whitespace-nowrap">
											<p className="font-medium">{row.latestEventLabel}</p>
											<p className="text-muted-foreground text-xs">
												{formatManilaDateTime(row.latestEventAt)}
											</p>
										</TableCell>
									</TableRow>
									{expandedIds.has(row.id) ? (
										<TableRow>
											<TableCell colSpan={colSpan} className="p-2">
												<UploadDetailPanel row={row} />
											</TableCell>
										</TableRow>
									) : null}
								</React.Fragment>
							))
						)}
					</TableBody>
				</Table>
			</div>

			{data && data.total > PAGE_SIZE ? (
				<div className="flex flex-wrap items-center justify-between gap-2 text-sm">
					<p className="text-muted-foreground tabular-nums">
						Showing {pageStart.toLocaleString()}–{pageEnd.toLocaleString()} of{" "}
						{data.total.toLocaleString()}
					</p>
					<div className="flex gap-2">
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={offset === 0}
							onClick={() => setOffset(current => Math.max(0, current - PAGE_SIZE))}
						>
							Previous
						</Button>
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={pageEnd >= data.total}
							onClick={() => setOffset(current => current + PAGE_SIZE)}
						>
							Next
						</Button>
					</div>
				</div>
			) : null}
		</div>
	)

	if (embedded) {
		return body
	}

	return (
		<Card className="min-w-0 overflow-hidden">
			<CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
				<div className="space-y-1">
					<CardTitle>Upload progress</CardTitle>
					<CardDescription>
						Uploaded documents whose latest event falls in this period and where each one is
						now.
					</CardDescription>
				</div>
			</CardHeader>
			<CardContent>{body}</CardContent>
		</Card>
	)
}
