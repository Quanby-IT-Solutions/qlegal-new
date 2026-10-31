"use client"

import * as React from "react"

import type { ConsultationLogRow, ConsultationLogStage } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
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
	CONSULTATION_LOGS_REFRESH_MS,
	useConsultationLogsQuery,
} from "@/features/admin/api/admin-consultation-logs.hooks"
import { formatManilaDateTime, formatFeePhp } from "@/features/admin/lib/notarization-log-labels"

const PAGE_SIZE = 25

const STAGE_LABELS: Record<ConsultationLogStage, string> = {
	awaiting_lawyer: "Awaiting lawyer",
	under_review: "Under review",
	quote_sent: "Quote sent",
	approved: "Approved",
	in_session: "In consultation",
	completed: "Completed",
	cancelled: "Cancelled",
}

const STAGE_ORDER: ConsultationLogStage[] = [
	"awaiting_lawyer",
	"under_review",
	"quote_sent",
	"approved",
	"in_session",
	"completed",
	"cancelled",
]

const PROGRESS_STEPS: Exclude<ConsultationLogStage, "cancelled">[] = [
	"awaiting_lawyer",
	"under_review",
	"quote_sent",
	"approved",
	"in_session",
	"completed",
]

const DRR_STATUS_LABELS: Record<string, string> = {
	open: "Open",
	pending: "Pending review",
	quote_sent: "Quote sent",
	approved: "Approved",
	rejected: "Rejected",
	declined: "Declined",
	cancelled: "Cancelled",
}

const APPOINTMENT_STATUS_LABELS: Record<string, string> = {
	pending: "Pending",
	quote_sent: "Quote sent",
	confirmed: "Confirmed",
	in_session: "In session",
	ended: "Ended",
	declined: "Declined",
	cancelled: "Cancelled",
}

const PAYMENT_CHANNEL_LABELS: Record<string, string> = {
	altpaynet: "AltPayNet",
	external: "External",
	cash: "Cash",
	billing_arrangement: "Billing arrangement",
	waived: "Waived",
}

function stageVariant(
	stage: ConsultationLogStage
): "default" | "secondary" | "destructive" | "outline" {
	if (stage === "completed") return "default"
	if (stage === "cancelled") return "destructive"
	if (stage === "in_session") return "secondary"
	return "outline"
}

function stageStep(stage: ConsultationLogStage): number {
	return stage === "cancelled" ? 0 : PROGRESS_STEPS.indexOf(stage) + 1
}

function StageProgress({ row }: { row: ConsultationLogRow }) {
	const step = stageStep(row.stage)
	const label = STAGE_LABELS[row.stage]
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
						? "Cancelled"
						: `Step ${step} of ${PROGRESS_STEPS.length}: ${label}`
				}
				className="flex gap-0.5"
			>
				{PROGRESS_STEPS.map((s, index) => (
					<span
						key={s}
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

function ConsultationDetailPanel({ row }: { row: ConsultationLogRow }) {
	return (
		<div className="bg-muted/50 grid gap-x-8 gap-y-1 rounded-md px-4 py-3 sm:grid-cols-2 lg:grid-cols-3">
			<DetailItem label="Request status" value={DRR_STATUS_LABELS[row.drrStatus] ?? row.drrStatus} />
			<DetailItem
				label="Appointment"
				value={
					row.appointmentStatus
						? APPOINTMENT_STATUS_LABELS[row.appointmentStatus] ?? row.appointmentStatus
						: "—"
				}
			/>
			<DetailItem
				label="Mode"
				value={
					row.sessionMode === "remote"
						? "Remote"
						: row.sessionMode === "in_person"
							? "In person"
							: "Hybrid"
				}
			/>
			<DetailItem
				label="Payment"
				value={
					row.paymentChannel
						? PAYMENT_CHANNEL_LABELS[row.paymentChannel] ?? row.paymentChannel
						: "—"
				}
			/>
			<DetailItem label="Fee" value={formatFeePhp(row.feePhp)} />
			<DetailItem
				label="Duration"
				value={row.durationMinutes ? `${row.durationMinutes} min` : "—"}
			/>
			{row.appointmentId ? (
				<DetailItem label="Appointment ID" value={row.appointmentId} />
			) : null}
			<DetailItem
				label="Quote sent"
				value={row.quoteSentAt ? formatManilaDateTime(row.quoteSentAt) : "—"}
			/>
			<DetailItem
				label="Responded"
				value={row.respondedAt ? formatManilaDateTime(row.respondedAt) : "—"}
			/>
			<DetailItem
				label="Confirmed"
				value={row.confirmedAt ? formatManilaDateTime(row.confirmedAt) : "—"}
			/>
			{row.stage === "cancelled" ? (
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

function SummaryCard({
	label,
	value,
	comparison,
}: {
	label: string
	value: number
	comparison?: number
}) {
	const delta = (comparison !== null && comparison !== undefined) ? value - comparison : null
	return (
		<Card>
			<CardContent className="pt-4 pb-3">
				<p className="text-muted-foreground text-xs font-medium">{label}</p>
				<p className="text-2xl font-bold tabular-nums">{value.toLocaleString()}</p>
				{(delta !== null && delta !== undefined) ? (
					<p
						className={cn(
							"text-xs tabular-nums",
							delta > 0 ? "text-green-600" : delta < 0 ? "text-red-600" : "text-muted-foreground"
						)}
					>
						{delta > 0 ? "+" : ""}
						{delta.toLocaleString()} vs previous period
					</p>
				) : null}
			</CardContent>
		</Card>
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
			Live · updates every {CONSULTATION_LOGS_REFRESH_MS / 1000}s
			{updatedAt ? ` · ${formatManilaDateTime(new Date(updatedAt).toISOString())}` : ""}
		</p>
	)
}

function defaultDateRange(): { from: string; to: string } {
	const today = new Date()
	const manila = new Date(today.toLocaleString("en-US", { timeZone: "Asia/Manila" }))
	const iso = manila.toISOString().slice(0, 10)
	return { from: iso, to: iso }
}

export function AdminConsultationLogsContent() {
	const defaults = React.useMemo(() => defaultDateRange(), [])
	const [from, setFrom] = React.useState(defaults.from)
	const [to, setTo] = React.useState(defaults.to)
	const [q, setQ] = React.useState("")
	const [search, setSearch] = React.useState("")
	const [stage, setStage] = React.useState<ConsultationLogStage | undefined>()
	const [offset, setOffset] = React.useState(0)
	const [expandedIds, setExpandedIds] = React.useState<Set<string>>(new Set())

	const debounceRef = React.useRef<ReturnType<typeof setTimeout>>(undefined)
	function onSearchChange(value: string) {
		setSearch(value)
		clearTimeout(debounceRef.current)
		debounceRef.current = setTimeout(() => {
			setQ(value)
			setOffset(0)
			setExpandedIds(new Set())
		}, 300)
	}

	const data = useConsultationLogsQuery({
		from,
		to,
		q: q || undefined,
		stage,
		limit: PAGE_SIZE,
		offset,
	})

	const result = data.data
	const allCount = result
		? Object.values(result.stageCounts).reduce((sum, n) => sum + n, 0)
		: 0
	const pageStart = result && result.total > 0 ? result.offset + 1 : 0
	const pageEnd = result ? Math.min(result.offset + result.rows.length, result.total) : 0

	function selectStage(next: ConsultationLogStage | undefined) {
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

	function changeRange(newFrom: string, newTo: string) {
		setFrom(newFrom)
		setTo(newTo)
		setOffset(0)
		setExpandedIds(new Set())
	}

	return (
		<div className="space-y-6">
			{/* Date range + search */}
			<Card>
				<CardContent className="flex flex-wrap items-end gap-4 pt-4 pb-3">
					<div className="space-y-1">
						<label className="text-muted-foreground text-xs font-medium">From</label>
						<Input
							type="date"
							value={from}
							onChange={e => changeRange(e.target.value, to)}
							className="w-40"
						/>
					</div>
					<div className="space-y-1">
						<label className="text-muted-foreground text-xs font-medium">To</label>
						<Input
							type="date"
							value={to}
							onChange={e => changeRange(from, e.target.value)}
							className="w-40"
						/>
					</div>
					<div className="space-y-1 flex-1 min-w-48">
						<label className="text-muted-foreground text-xs font-medium">Search</label>
						<Input
							type="search"
							placeholder="Client, lawyer, or title…"
							value={search}
							onChange={e => onSearchChange(e.target.value)}
						/>
					</div>
					<LiveIndicator updatedAt={data.dataUpdatedAt} fetching={data.isFetching} />
				</CardContent>
			</Card>

			{/* Summary cards */}
			{result ? (
				<div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
					<SummaryCard
						label="Total"
						value={result.summary.total}
					/>
					<SummaryCard
						label="Completed"
						value={result.summary.completed}
						comparison={result.summary.previousCompleted}
					/>
					<SummaryCard label="In session" value={result.summary.inSession} />
					<SummaryCard label="Cancelled" value={result.summary.cancelled} />
					<SummaryCard label="Lawyers" value={result.summary.uniqueLawyers} />
					<Card>
						<CardContent className="pt-4 pb-3">
							<p className="text-muted-foreground text-xs font-medium">Fees</p>
							<p className="text-2xl font-bold tabular-nums">
								{formatFeePhp(result.summary.totalFeePhp)}
							</p>
						</CardContent>
					</Card>
				</div>
			) : null}

			{/* Lawyers breakdown */}
			{result && result.byEnp.length > 0 ? (
				<Card>
					<CardHeader>
						<CardTitle className="text-base">Top lawyers</CardTitle>
					</CardHeader>
					<CardContent>
						<div className="flex flex-wrap gap-3">
							{result.byEnp.map(enp => (
								<button
									key={enp.enpUserId}
									type="button"
									className="bg-muted hover:bg-muted/80 rounded-lg px-3 py-2 text-left text-sm transition"
									onClick={() => {
										/* future: filter by enp */
									}}
								>
									<p className="font-medium">{enp.enpName}</p>
									<p className="text-muted-foreground text-xs tabular-nums">
										{enp.count} total · {enp.completed} completed
										{enp.feePhp > 0 ? ` · ${formatFeePhp(enp.feePhp)}` : ""}
									</p>
								</button>
							))}
						</div>
					</CardContent>
				</Card>
			) : null}

			{/* Stage filter + table */}
			<Card className="min-w-0 overflow-hidden">
				<CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
					<div className="space-y-1">
						<CardTitle>Consultations</CardTitle>
						<CardDescription>
							Consultation requests with activity in this period and their current status.
						</CardDescription>
					</div>
				</CardHeader>
				<CardContent className="space-y-4">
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
						{STAGE_ORDER.map(value => (
							<Button
								key={value}
								type="button"
								size="sm"
								variant={stage === value ? "default" : "outline"}
								aria-pressed={stage === value}
								onClick={() => selectStage(value)}
							>
								{STAGE_LABELS[value]}
								<span className="tabular-nums opacity-80">
									{(result?.stageCounts[value] ?? 0).toLocaleString()}
								</span>
							</Button>
						))}
					</div>

					{data.isError ? (
						<p className="text-destructive text-sm">
							Could not load consultation logs.{" "}
							<button
								type="button"
								className="underline"
								onClick={() => void data.refetch()}
							>
								Try again
							</button>
						</p>
					) : null}

					<div className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Document</TableHead>
									<TableHead>Lawyer</TableHead>
									<TableHead>Progress</TableHead>
									<TableHead>Fee</TableHead>
									<TableHead>Scheduled</TableHead>
									<TableHead>Last update</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{data.isLoading ? (
									<TableRow>
										<TableCell
											colSpan={6}
											className="text-muted-foreground py-8 text-center"
										>
											Loading consultations…
										</TableCell>
									</TableRow>
								) : !result || result.rows.length === 0 ? (
									<TableRow>
										<TableCell
											colSpan={6}
											className="text-muted-foreground py-8 text-center"
										>
											{stage
												? `No consultations at "${STAGE_LABELS[stage]}" in this period.`
												: "No consultation activity in this period."}
										</TableCell>
									</TableRow>
								) : (
									result.rows.map(row => (
										<React.Fragment key={row.id}>
											<TableRow
												className="cursor-pointer hover:bg-muted/50"
												onClick={() => toggleExpanded(row.id)}
												title="Click to see detailed status"
											>
												<TableCell className="max-w-72">
													<p
														className="truncate font-medium"
														title={row.title}
													>
														{row.title}
													</p>
													<p
														className="text-muted-foreground truncate text-xs"
														title={row.clientEmail}
													>
														{row.clientName}
													</p>
												</TableCell>
												<TableCell className="whitespace-nowrap">
													{row.enpName ?? (
														<span className="text-muted-foreground">
															Not assigned
														</span>
													)}
												</TableCell>
												<TableCell>
													<StageProgress row={row} />
												</TableCell>
												<TableCell className="text-sm whitespace-nowrap tabular-nums">
													{formatFeePhp(row.feePhp)}
												</TableCell>
												<TableCell className="text-muted-foreground text-sm whitespace-nowrap">
													{row.scheduledAt
														? formatManilaDateTime(row.scheduledAt)
														: "—"}
												</TableCell>
												<TableCell className="text-muted-foreground text-sm whitespace-nowrap">
													{formatManilaDateTime(row.lastActivityAt)}
												</TableCell>
											</TableRow>
											{expandedIds.has(row.id) ? (
												<TableRow>
													<TableCell colSpan={6} className="p-2">
														<ConsultationDetailPanel row={row} />
													</TableCell>
												</TableRow>
											) : null}
										</React.Fragment>
									))
								)}
							</TableBody>
						</Table>
					</div>

					{result && result.total > PAGE_SIZE ? (
						<div className="flex flex-wrap items-center justify-between gap-2 text-sm">
							<p className="text-muted-foreground tabular-nums">
								Showing {pageStart.toLocaleString()}–{pageEnd.toLocaleString()} of{" "}
								{result.total.toLocaleString()}
							</p>
							<div className="flex gap-2">
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={offset === 0}
									onClick={() =>
										setOffset(current => Math.max(0, current - PAGE_SIZE))
									}
								>
									Previous
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={pageEnd >= result.total}
									onClick={() => setOffset(current => current + PAGE_SIZE)}
								>
									Next
								</Button>
							</div>
						</div>
					) : null}
				</CardContent>
			</Card>
		</div>
	)
}
