"use client"

import * as React from "react"
import { toast } from "sonner"

import type { EnbAccessRequest } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { SendCtcQuoteDialog } from "@/features/registry/components/send-ctc-quote-dialog"
import { useDecideEnbAccessRequestMutation } from "@/features/registry/api/registry.hooks"

import { EnbAccessDecideDialog } from "./enb-access-decide-dialog"

interface EnbAccessRequestsPanelProps {
	requests: EnbAccessRequest[]
	isLoading?: boolean
	isError?: boolean
	onRetry?: () => void
	openDecideRequestId?: string | null
	onOpenDecideRequestIdChange?: (id: string | null) => void
}

function outcomeBadge(outcome: EnbAccessRequest["outcome"]) {
	if (outcome === "granted") return <Badge>Granted</Badge>
	if (outcome === "refused") return <Badge variant="destructive">Refused</Badge>
	return <Badge variant="outline">Pending</Badge>
}

function enbPaymentBadge(row: EnbAccessRequest) {
	if (row.requesterPaymentMethod !== "online") {
		if (row.certifiedTrueCopy || row.enbComplianceForm) {
			return (
				<Badge variant="outline" className="text-[9px]">
					Cash
				</Badge>
			)
		}
		return <span className="text-muted-foreground text-xs">—</span>
	}

	const status = row.ctcPaymentStatus
	if (status === "succeeded") {
		return (
			<Badge className="bg-emerald-600/90 text-[9px] hover:bg-emerald-600/90">Paid online</Badge>
		)
	}
	if (status === "processing" || status === "pending") {
		return (
			<Badge
				variant="outline"
				className="border-amber-500/50 bg-amber-500/15 text-[9px] text-amber-100"
			>
				Payment pending
			</Badge>
		)
	}
	if (status === "failed") {
		return (
			<Badge variant="destructive" className="text-[9px]">
				Payment failed
			</Badge>
		)
	}
	if (status === "cancelled") {
		return (
			<Badge variant="outline" className="text-[9px]">
				Payment cancelled
			</Badge>
		)
	}

	return (
		<Badge
			variant="outline"
			className="border-amber-500/50 bg-amber-500/15 text-[9px] text-amber-100"
		>
			Unpaid
		</Badge>
	)
}

export function EnbAccessRequestsPanel({
	requests,
	isLoading = false,
	isError = false,
	onRetry,
	openDecideRequestId = null,
	onOpenDecideRequestIdChange,
}: EnbAccessRequestsPanelProps) {
	const decideMutation = useDecideEnbAccessRequestMutation()
	const [decideTarget, setDecideTarget] = React.useState<EnbAccessRequest | null>(null)
	const [quoteTarget, setQuoteTarget] = React.useState<EnbAccessRequest | null>(null)

	const rows = requests
	const pendingCtcCount = rows.filter(r => r.certifiedTrueCopy && r.outcome === "pending").length

	React.useEffect(() => {
		if (!openDecideRequestId) return
		const match = rows.find(r => r.id === openDecideRequestId)
		if (match) {
			setDecideTarget(match)
			onOpenDecideRequestIdChange?.(null)
		}
	}, [openDecideRequestId, onOpenDecideRequestIdChange, rows])

	async function submitDecision(
		outcome: "granted" | "refused",
		opts?: {
			enpSignatureImageData?: string
			refusalReason?: string
		}
	) {
		if (!decideTarget) return
		const resolvedRefusalReason = opts?.refusalReason ?? ""
		if (outcome === "refused" && !resolvedRefusalReason.trim()) {
			toast.error("Refusal reason is required")
			return
		}
		try {
			await decideMutation.mutateAsync({
				id: decideTarget.id,
				outcome,
				refusalReason: outcome === "refused" ? resolvedRefusalReason.trim() : undefined,
				enpSignatureImageData: opts?.enpSignatureImageData,
			})
			toast.success(outcome === "granted" ? "Request granted" : "Request refused and recorded")
			setDecideTarget(null)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not update request"))
		}
	}

	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div>
					<h3 className="text-sm font-semibold">ENB inspect / copy requests</h3>
					<p className="text-muted-foreground text-xs">
						Principal certified true copy requests, virtual inspect/copy requests through the ENF,
						and physically logged requests (ENB Rule c).
					</p>
					{pendingCtcCount > 0 ? (
						<p className="text-primary mt-1 text-xs font-medium">
							{pendingCtcCount} certified true copy request
							{pendingCtcCount === 1 ? "" : "s"} awaiting your decision
						</p>
					) : null}
				</div>
			</div>

			{isError ? (
				<div className="bg-destructive/10 text-destructive border-destructive/30 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
					<span>Could not load ENB access requests.</span>
					{onRetry ? (
						<Button size="sm" variant="outline" onClick={() => onRetry()}>
							Retry
						</Button>
					) : null}
				</div>
			) : isLoading ? (
				<p className="text-muted-foreground text-sm">Loading access requests…</p>
			) : rows.length === 0 ? (
				<p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
					No inspect or copy requests yet. Principals can submit virtual requests from{" "}
					<strong className="text-foreground font-medium">ENB Access</strong>, certified true copy
					requests from <strong className="text-foreground font-medium">Signed</strong>.
				</p>
			) : (
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Date</TableHead>
							<TableHead>Requester</TableHead>
							<TableHead>Type</TableHead>
							<TableHead>Entry</TableHead>
							<TableHead>Payment</TableHead>
							<TableHead>Outcome</TableHead>
							<TableHead />
						</TableRow>
					</TableHeader>
					<TableBody>
						{rows.map(row => (
							<TableRow
								key={row.id}
								className={
									row.certifiedTrueCopy && row.outcome === "pending" ? "bg-primary/5" : undefined
								}
							>
								<TableCell className="text-xs">
									{new Date(row.requestedAt).toLocaleDateString()}
								</TableCell>
								<TableCell className="text-xs">{row.requesterName}</TableCell>
								<TableCell className="text-xs">
									<div className="flex flex-wrap items-center gap-1">
										<span className="capitalize">{row.requestType}</span>
										{row.certifiedTrueCopy ? (
											<Badge variant="secondary" className="text-[9px]">
												CTC
											</Badge>
										) : row.requestMode === "physical" ? (
											<Badge variant="outline" className="text-[9px]">
												Physical
											</Badge>
										) : row.requesterUserId ? (
											<Badge variant="outline" className="text-[9px]">
												Virtual
											</Badge>
										) : (
											<Badge variant="outline" className="text-[9px]">
												In person
											</Badge>
										)}
									</div>
								</TableCell>
								<TableCell className="font-mono text-xs">
									{row.entryNumber ?? row.bookNo ?? "—"}
								</TableCell>
								<TableCell>{enbPaymentBadge(row)}</TableCell>
								<TableCell>{outcomeBadge(row.outcome)}</TableCell>
								<TableCell>
									{row.outcome === "pending" ? (
										<div className="flex flex-col items-end gap-1">
											{row.certifiedTrueCopy ? (
												<Button
													size="sm"
													variant="outline"
													onClick={() => setQuoteTarget(row)}
												>
													{row.quotedFeePhp ? "Update quote" : "Send quote"}
												</Button>
											) : null}
											<Button
												size="sm"
												variant="outline"
												disabled={
													row.certifiedTrueCopy &&
													(row.quotedFeePhp == null ||
														(row.requesterPaymentMethod === "online" &&
															row.ctcPaymentStatus !== "succeeded"))
												}
												title={
													row.certifiedTrueCopy && row.quotedFeePhp == null
														? "Send a fee quote first"
														: row.certifiedTrueCopy &&
															  row.requesterPaymentMethod === "online" &&
															  row.ctcPaymentStatus !== "succeeded"
															? "Client must pay before you can grant"
															: undefined
												}
												onClick={() => setDecideTarget(row)}
											>
												{row.certifiedTrueCopy ? "Review & sign" : "Decide"}
											</Button>
										</div>
									) : row.refusalReason ? (
										<span className="text-muted-foreground text-xs">{row.refusalReason}</span>
									) : null}
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			)}

			<SendCtcQuoteDialog
				open={Boolean(quoteTarget)}
				onOpenChange={open => {
					if (!open) setQuoteTarget(null)
				}}
				request={quoteTarget}
			/>

			<EnbAccessDecideDialog
				open={Boolean(decideTarget)}
				onOpenChange={open => !open && setDecideTarget(null)}
				request={decideTarget}
				isSubmitting={decideMutation.isPending}
				onGrant={opts =>
					void submitDecision("granted", { enpSignatureImageData: opts?.enpSignatureImageData })
				}
				onRefuse={reason => void submitDecision("refused", { refusalReason: reason })}
			/>
		</div>
	)
}
