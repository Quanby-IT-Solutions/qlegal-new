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
import { EnbAccessDecideDialog } from "@/features/enb-access/components/enb-access-decide-dialog"
import { useDecideEnbAccessRequestMutation } from "@/features/registry/api/registry.hooks"
import { useRegistryReadOnly } from "@/features/registry/lib/registry-acting-enp-context"

import { SendCtcQuoteDialog } from "./send-ctc-quote-dialog"

interface RegistryCtcRequestsSectionProps {
	requests: EnbAccessRequest[]
	isLoading?: boolean
	isError?: boolean
	onRetry?: () => void
}

function formatFee(amount: number | null | undefined) {
	if (typeof amount !== "number" || amount <= 0) return null
	return `₱${amount.toLocaleString("en-PH")}`
}

export function RegistryCtcRequestsSection({
	requests,
	isLoading = false,
	isError = false,
	onRetry,
}: RegistryCtcRequestsSectionProps) {
	const decideMutation = useDecideEnbAccessRequestMutation()
	// Secretaries view CTC requests only; quoting and granting stay with the ENP.
	const readOnly = useRegistryReadOnly()
	const [decideTarget, setDecideTarget] = React.useState<EnbAccessRequest | null>(null)
	const [quoteTarget, setQuoteTarget] = React.useState<EnbAccessRequest | null>(null)

	const rows = React.useMemo(
		() =>
			[...requests.filter(r => r.certifiedTrueCopy)].sort(
				(a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
			),
		[requests]
	)

	const pendingCount = rows.filter(r => r.outcome === "pending").length

	async function submitDecision(
		outcome: "granted" | "refused",
		opts?: { enpSignatureImageData?: string; refusalReason?: string }
	) {
		if (!decideTarget) return
		if (outcome === "refused" && !opts?.refusalReason?.trim()) {
			toast.error("Refusal reason is required")
			return
		}
		try {
			await decideMutation.mutateAsync({
				id: decideTarget.id,
				outcome,
				refusalReason: outcome === "refused" ? opts?.refusalReason?.trim() : undefined,
				enpSignatureImageData: opts?.enpSignatureImageData,
			})
			toast.success(
				outcome === "granted" ? "Certified true copy granted" : "Request refused and recorded"
			)
			setDecideTarget(null)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not update request"))
		}
	}

	return (
		<section className="space-y-3 rounded-lg border px-4 py-4">
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div>
					<h2 className="text-sm font-semibold">Certified true copy requests</h2>
					<p className="text-muted-foreground text-xs">
						Documents clients requested as certified true copies. Send a fee quote, wait for the
						client to pay the e-invoice, then grant with your electronic signature.
					</p>
					{pendingCount > 0 ? (
						<p className="text-primary mt-1 text-xs font-medium">
							{pendingCount} pending request{pendingCount === 1 ? "" : "s"}
						</p>
					) : null}
				</div>
			</div>

			{isError ? (
				<div className="bg-destructive/10 text-destructive border-destructive/30 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
					<span>Could not load certified true copy requests.</span>
					{onRetry ? (
						<Button size="sm" variant="outline" onClick={() => onRetry()}>
							Retry
						</Button>
					) : null}
				</div>
			) : isLoading ? (
				<p className="text-muted-foreground text-sm">Loading CTC requests…</p>
			) : rows.length === 0 ? (
				<p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
					No certified true copy requests yet. When a client requests a CTC from a notarized
					document, it appears here and is linked to the matching notarial book entry.
				</p>
			) : (
				<div className="overflow-x-auto">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Document</TableHead>
								<TableHead>Requester</TableHead>
								<TableHead>Requested</TableHead>
								<TableHead>Quote</TableHead>
								<TableHead>Payment</TableHead>
								<TableHead>Status</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{rows.map(row => {
								const quoteLabel = formatFee(row.quotedFeePhp)
								const quoteReady = Boolean(quoteLabel)
								const paid = row.ctcPaymentStatus === "succeeded"
								const canGrant = row.outcome === "pending" && quoteReady && paid

								return (
									<TableRow key={row.id}>
										<TableCell className="max-w-[14rem]">
											<p className="truncate text-sm font-medium">
												{row.registryActTitle ?? "Notarial entry"}
											</p>
											{row.entryNumber ? (
												<p className="text-muted-foreground text-xs">Entry {row.entryNumber}</p>
											) : null}
										</TableCell>
										<TableCell>
											<p className="text-sm">{row.requesterName}</p>
											<p className="text-muted-foreground max-w-[12rem] truncate text-xs">
												{row.lawfulPurpose}
											</p>
										</TableCell>
										<TableCell className="text-muted-foreground text-xs whitespace-nowrap">
											{new Date(row.requestedAt).toLocaleDateString()}
										</TableCell>
										<TableCell>
											{quoteLabel ? (
												<span className="text-sm font-medium">{quoteLabel}</span>
											) : (
												<Badge variant="outline" className="text-[0.5625rem]">
													Awaiting quote
												</Badge>
											)}
										</TableCell>
										<TableCell>
											{paid ? (
												<Badge className="bg-emerald-600/90 text-[0.5625rem] hover:bg-emerald-600/90">
													Paid
												</Badge>
											) : quoteReady ? (
												<Badge
													variant="outline"
													className="border-amber-500/50 bg-amber-500/15 text-[0.5625rem]"
												>
													Awaiting payment
												</Badge>
											) : (
												<span className="text-muted-foreground text-xs">—</span>
											)}
										</TableCell>
										<TableCell>
											{row.outcome === "granted" ? (
												<Badge>Granted</Badge>
											) : row.outcome === "refused" ? (
												<Badge variant="destructive">Refused</Badge>
											) : (
												<Badge variant="outline">Pending</Badge>
											)}
										</TableCell>
										<TableCell className="text-right">
											{row.outcome === "pending" && !readOnly ? (
												<div className="flex flex-wrap justify-end gap-1.5">
													<Button
														type="button"
														size="sm"
														variant="outline"
														onClick={() => setQuoteTarget(row)}
													>
														{quoteReady ? "Update quote" : "Send quote"}
													</Button>
													<Button
														type="button"
														size="sm"
														disabled={!canGrant}
														title={
															!quoteReady
																? "Send a quote first"
																: !paid
																	? "Client must pay the e-invoice before you can grant"
																	: undefined
														}
														onClick={() => setDecideTarget(row)}
													>
														Review &amp; sign
													</Button>
												</div>
											) : (
												<span className="text-muted-foreground text-xs">—</span>
											)}
										</TableCell>
									</TableRow>
								)
							})}
						</TableBody>
					</Table>
				</div>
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
				onOpenChange={open => {
					if (!open) setDecideTarget(null)
				}}
				request={decideTarget}
				isSubmitting={decideMutation.isPending}
				onGrant={input => void submitDecision("granted", input)}
				onRefuse={refusalReason => void submitDecision("refused", { refusalReason })}
			/>
		</section>
	)
}
