"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"

import type { CtcPaymentStatus } from "@repo/contracts"

import { cn } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"
import { EinvoicePaymentStatus } from "@/features/appointments/components/einvoice-payment-status"
import { MeetingFeeBreakdownView } from "@/features/appointments/components/meeting/meeting-fee-breakdown"
import { useCtcPaymentStatusQuery } from "@/features/signed/api/signed.hooks"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

function formatFeePhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function CtcPaymentPanel({
	requestId,
	onPaid,
	compact = false,
}: {
	requestId: string
	onPaid?: () => void
	compact?: boolean
}) {
	const queryClient = useQueryClient()
	const statusQ = useCtcPaymentStatusQuery(requestId)

	const status = statusQ.data as CtcPaymentStatus | undefined
	const paid = status?.paid ?? false
	const einvoiceMode = Boolean(status?.einvoiceEnabled || status?.einvoice?.paymentUrl)

	React.useEffect(() => {
		if (!paid) return
		void queryClient.invalidateQueries({ queryKey: api.signed.listDocuments.key() })
		void queryClient.invalidateQueries({
			queryKey: api.signed.getCtcPaymentStatus.key({ input: { requestId } }),
		})
		void queryClient.invalidateQueries({
			queryKey: api.registry.listEnbAccessRequests.key(),
		})
		onPaid?.()
	}, [paid, onPaid, queryClient, requestId])

	if (statusQ.isLoading) {
		return <p className="text-muted-foreground text-xs">Loading payment…</p>
	}
	if (statusQ.isError) {
		return (
			<p className="text-destructive text-xs" role="alert">
				Could not load payment status.
			</p>
		)
	}

	if (status?.quotePending) {
		return (
			<p className="text-muted-foreground text-xs leading-relaxed">
				{status.einvoiceEnabled
					? "Your notary has not sent a fee quote yet. We will email you an e-invoice once the quote arrives."
					: "Your notary has not sent a fee quote yet."}
			</p>
		)
	}

	if (paid) {
		return (
			<p className="text-xs font-medium text-emerald-600">
				{status?.einvoice
					? `Paid through e-invoice ${status.einvoice.referenceNo ?? ""}`.trim()
					: "Paid"}
				{status?.einvoice
					? ` · ${formatFeePhp(status.einvoice.amountPhp)}`
					: typeof status?.quotedFeePhp === "number"
						? ` · ${formatFeePhp(status.quotedFeePhp)}`
						: ""}
			</p>
		)
	}

	const feePhp = status?.quotedFeePhp ?? status?.totalFeePhp ?? 0

	return (
		<div className={cn("space-y-4", compact ? "text-xs" : "text-sm")}>
			{status?.breakdown && status.breakdown.totalPhp > 0 ? (
				<div className="border-border/70 space-y-2 rounded-lg border p-3">
					<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Fee</p>
					<MeetingFeeBreakdownView breakdown={status.breakdown} className="w-full" />
				</div>
			) : (
				<p className="text-lg font-semibold tabular-nums">{formatFeePhp(feePhp)}</p>
			)}
			{einvoiceMode ? (
				<EinvoicePaymentStatus
					einvoice={status?.einvoice}
					amountDuePhp={status?.totalFeePhp ?? feePhp}
					checking={statusQ.isFetching}
					onCheckStatus={() => void statusQ.refetch()}
				/>
			) : (
				<p className="text-muted-foreground text-xs leading-relaxed">
					Online payment is not available for this quote.
				</p>
			)}
		</div>
	)
}
