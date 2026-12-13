"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"

import type { AdminPostpaidWaiveRequestDetail } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { cn } from "@/core/lib/utils"
import { env } from "@/env"
import { orpcClient } from "@/services/orpc/client"
import {
	PostpaidListError,
	waiveStatusBadge,
} from "@/features/admin/components/admin-postpaid-list-parts"
import { formatPhpAmount, formatPostpaidDate } from "@/features/tokens/lib/postpaid-display"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")

type WaiveDetailClient = {
	tokens: {
		adminGetPostpaidWaiveRequestDetail: (input: {
			requestId: string
		}) => Promise<AdminPostpaidWaiveRequestDetail>
	}
}

const client = orpcClient as unknown as WaiveDetailClient

type WaiveRequest = AdminPostpaidWaiveRequestDetail["request"]

function formatDateTime(iso: string | null | undefined): string {
	if (!iso) return "—"
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return "—"
	return d.toLocaleString("en-PH", {
		timeZone: "Asia/Manila",
		month: "short",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
	})
}

function humanize(value: string | null | undefined): string {
	if (!value) return "—"
	const text = value.replaceAll("_", " ")
	return text.charAt(0).toUpperCase() + text.slice(1)
}

const CANCELLED_BY_LABELS: Record<string, string> = { client: "Client", enp: "ENP" }
const ROLE_LABELS: Record<string, string> = {
	enp: "ENP",
	client: "Client",
	guest_signer: "Guest signer",
	admin_host: "Admin host",
	unknown: "Unknown",
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 py-1 text-sm">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="min-w-0 break-words">{children}</dd>
		</div>
	)
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
	return (
		<section className="space-y-2">
			<h3 className="text-sm font-semibold">{title}</h3>
			{children}
		</section>
	)
}

function DetailSkeleton() {
	return (
		<div className="space-y-6" aria-busy="true">
			{[0, 1, 2, 3, 4, 5].map(i => (
				<div key={i} className="space-y-2">
					<Skeleton className="h-4 w-28" />
					<Skeleton className="h-16 w-full" />
				</div>
			))}
		</div>
	)
}

function DetailBody({ detail }: { detail: AdminPostpaidWaiveRequestDetail }) {
	const { request, appointment, sessionRoom, participants, charges, otherWaiveRequests } = detail
	const apptClosed = appointment?.status === "cancelled" || appointment?.status === "declined"
	return (
		<div className="space-y-6">
			<Section title="Request">
				<dl>
					<Field label="Requested">
						{formatQreditsLabel(request.requestedTokens)} ({formatPhpAmount(request.postpaidPhp)})
					</Field>
					<Field label="Charge">{request.chargeLabel}</Field>
					<Field label="ENP reason">
						<span className="whitespace-pre-wrap">{request.reason}</span>
					</Field>
					<Field label="Client refund">
						{request.enpRefundedClient ? (
							<span className="flex flex-wrap items-center gap-2">
								Yes — ENP refunded the client
								{request.refundProofFileObjectId ? (
									<a
										href={`${apiBase}/v1/files/${encodeURIComponent(request.refundProofFileObjectId)}`}
										target="_blank"
										rel="noopener noreferrer"
										className="text-primary text-xs font-medium underline underline-offset-2"
									>
										View proof
									</a>
								) : null}
							</span>
						) : (
							"No"
						)}
					</Field>
					<Field label="ENP">
						{request.enpName}
						<span className="text-muted-foreground block text-xs">{request.enpEmail}</span>
					</Field>
					<Field label="Statement">{request.statementNumber ?? "—"}</Field>
					<Field label="Statement status">{humanize(request.statementStatus)}</Field>
					<Field label="Requested on">{formatDateTime(request.createdAt)}</Field>
					<Field label="Decided on">{formatDateTime(request.decidedAt)}</Field>
					{request.approvedReason ? (
						<Field label="Approval remarks">
							<span className="whitespace-pre-wrap">{request.approvedReason}</span>
						</Field>
					) : null}
					{request.rejectedReason ? (
						<Field label="Rejected reason">
							<span className="whitespace-pre-wrap">{request.rejectedReason}</span>
						</Field>
					) : null}
				</dl>
			</Section>

			<Section title="Appointment">
				<dl>
					<Field label="Title">{appointment?.title ?? "—"}</Field>
					<Field label="Status">{humanize(appointment?.status)}</Field>
					<Field label="Purpose">{appointment ? humanize(appointment.purpose) : "—"}</Field>
					<Field label="Scheduled">
						{appointment
							? `${formatDateTime(appointment.scheduledAt)} · ${appointment.durationMinutes} min`
							: "—"}
					</Field>
					<Field label="Cancelled by">
						{appointment?.cancelledBy
							? (CANCELLED_BY_LABELS[appointment.cancelledBy] ?? humanize(appointment.cancelledBy))
							: "—"}
					</Field>
					<Field label="Reason">
						{appointment?.cancelReasonCode || appointment?.cancelReasonText ? (
							<>
								{humanize(appointment.cancelReasonCode)}
								{appointment.cancelReasonText ? (
									<span className="text-muted-foreground block text-xs whitespace-pre-wrap">
										{appointment.cancelReasonText}
									</span>
								) : null}
							</>
						) : (
							"—"
						)}
					</Field>
					<Field label="ENP">{appointment?.enpName ?? "—"}</Field>
					<Field label="Client">
						{appointment?.clientName ?? "—"}
						{appointment?.clientEmail ? (
							<span className="text-muted-foreground block text-xs">{appointment.clientEmail}</span>
						) : null}
					</Field>
					<Field label="Last updated">{formatDateTime(appointment?.updatedAt)}</Field>
				</dl>
				{apptClosed ? (
					<p className="text-muted-foreground text-xs">
						Cancellation time is not stored; showing appointment last updated as the closest time.
					</p>
				) : null}
			</Section>

			<Section title="Session room">
				<dl>
					<Field label="Opened">{sessionRoom ? "Yes" : "No"}</Field>
					<Field label="Actual start">{formatDateTime(sessionRoom?.startedAt)}</Field>
					<Field label="Actual end">{formatDateTime(sessionRoom?.endedAt)}</Field>
					<Field label="Recording">
						{sessionRoom ? (sessionRoom.hasRecording ? "Yes" : "No") : "—"}
					</Field>
				</dl>
			</Section>

			<Section title="Participants">
				{participants.length === 0 ? (
					<p className="text-muted-foreground text-sm">No participants recorded.</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Name</TableHead>
								<TableHead>Role</TableHead>
								<TableHead>Joined</TableHead>
								<TableHead>Left</TableHead>
								<TableHead className="text-right">Minutes</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{participants.map((p, i) => (
								<TableRow key={`${p.joinedAt}-${i}`}>
									<TableCell>{p.name ?? "—"}</TableCell>
									<TableCell>{ROLE_LABELS[p.role] ?? humanize(p.role)}</TableCell>
									<TableCell className="text-xs tabular-nums">
										{formatDateTime(p.joinedAt)}
									</TableCell>
									<TableCell className="text-xs tabular-nums">{formatDateTime(p.leftAt)}</TableCell>
									<TableCell className="text-right tabular-nums">{p.minutes ?? "—"}</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				)}
			</Section>

			<Section title="Qredit charges">
				<ul className="space-y-1.5">
					{charges.map(charge => (
						<li
							key={charge.ledgerEntryId}
							className={cn(
								"flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm",
								charge.isWaiveTarget && "border-primary bg-primary/5"
							)}
						>
							<div>
								<p className="font-medium">
									{charge.label}
									{charge.isWaiveTarget ? (
										<Badge variant="outline" className="ml-2">
											This waive
										</Badge>
									) : null}
								</p>
								<p className="text-muted-foreground text-xs">{formatDateTime(charge.createdAt)}</p>
							</div>
							<div className="text-right tabular-nums">
								{formatQreditsLabel(charge.tokens)}
								<span className="text-muted-foreground block text-xs">
									{formatPhpAmount(charge.php)}
								</span>
							</div>
						</li>
					))}
				</ul>
			</Section>

			<Section title="Other waive requests">
				{otherWaiveRequests.length === 0 ? (
					<p className="text-muted-foreground text-sm">
						No other waive requests on this appointment.
					</p>
				) : (
					<ul className="space-y-1.5">
						{otherWaiveRequests.map(other => {
							const badge = waiveStatusBadge(other.status)
							return (
								<li
									key={other.id}
									className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
								>
									<div>
										<p className="font-medium">{other.chargeLabel}</p>
										<p className="text-muted-foreground text-xs">
											{formatPostpaidDate(other.createdAt)}
										</p>
									</div>
									<div className="flex items-center gap-2">
										<span className="tabular-nums">
											{formatQreditsLabel(other.requestedTokens)}
										</span>
										<Badge variant={badge.variant}>{badge.label}</Badge>
									</div>
								</li>
							)
						})}
					</ul>
				)}
			</Section>
		</div>
	)
}

/** Centered dialog for one waive request with its session context. */
export function AdminPostpaidWaiveDetailsDialog({
	requestId,
	onClose,
	onDecide,
}: {
	requestId: string | null
	onClose: () => void
	onDecide: (kind: "approve" | "reject", request: WaiveRequest) => void
}) {
	const detailQ = useQuery({
		queryKey: ["admin", "postpaid-waive-requests", "detail", requestId],
		enabled: requestId !== null,
		staleTime: 15_000,
		queryFn: () => client.tokens.adminGetPostpaidWaiveRequestDetail({ requestId: requestId ?? "" }),
	})
	const detail = detailQ.data
	const badge = detail ? waiveStatusBadge(detail.request.status) : null
	const isPending = detail?.request.status === "pending"

	return (
		<Dialog
			open={requestId !== null}
			disablePointerDismissal={false}
			onOpenChange={open => {
				if (!open) onClose()
			}}
		>
			<DialogContent className="flex max-h-[90vh] w-full max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
				<DialogHeader className="shrink-0 border-b p-4 pr-12">
					<div className="flex items-center gap-2">
						<DialogTitle>Waive request</DialogTitle>
						{badge ? <Badge variant={badge.variant}>{badge.label}</Badge> : null}
					</div>
					{detail ? (
						<DialogDescription>{detail.reviewSummary}</DialogDescription>
					) : detailQ.isError ? null : (
						<Skeleton className="h-4 w-64" />
					)}
				</DialogHeader>
				<div className="min-h-0 flex-1 overflow-y-auto p-4">
					{detailQ.isError ? (
						<PostpaidListError
							message="Could not load waive details."
							onRetry={() => void detailQ.refetch()}
						/>
					) : detail ? (
						<DetailBody detail={detail} />
					) : (
						<DetailSkeleton />
					)}
				</div>
				<DialogFooter className="bg-popover mx-0 mb-0 w-full shrink-0 flex-row justify-end rounded-none border-t">
					{detail && isPending ? (
						<>
							<Button
								type="button"
								variant="outline"
								className="text-destructive"
								onClick={() => onDecide("reject", detail.request)}
							>
								Reject
							</Button>
							<Button type="button" onClick={() => onDecide("approve", detail.request)}>
								Approve waive
							</Button>
						</>
					) : (
						<Button type="button" variant="outline" onClick={onClose}>
							Close
						</Button>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
