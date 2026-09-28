"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { CtcPaymentStatus } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"
import { EinvoicePaymentStatus } from "@/features/appointments/components/einvoice-payment-status"
import { MeetingFeeBreakdownView } from "@/features/appointments/components/meeting/meeting-fee-breakdown"
import {
	useCtcPaymentStatusQuery,
	usePayCtcFromWalletMutation,
} from "@/features/signed/api/signed.hooks"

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
	const payWallet = usePayCtcFromWalletMutation(requestId)

	const status = statusQ.data as CtcPaymentStatus | undefined
	const paid = status?.paid ?? false
	const einvoiceMode = Boolean(status?.einvoiceEnabled || status?.einvoice)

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
				{einvoiceMode
					? "Your notary has not sent a fee quote yet. We will email you an e-invoice once the quote arrives."
					: "Your notary has not sent a fee quote yet. Wallet payment unlocks once the quote arrives."}
			</p>
		)
	}

	if (paid) {
		return (
			<p className="text-xs font-medium text-emerald-600">
				{status?.einvoice
					? `Paid through e-invoice ${status.einvoice.referenceNo ?? ""}`.trim()
					: "Paid from QLegal Wallet"}
				{status?.einvoice
					? ` · ${formatFeePhp(status.einvoice.amountPhp)}`
					: typeof status?.quotedFeePhp === "number"
						? ` · ${formatFeePhp(status.quotedFeePhp)}`
						: ""}
			</p>
		)
	}

	const feePhp = status?.quotedFeePhp ?? status?.totalFeePhp ?? 0
	const walletBalance = status?.walletBalancePhp ?? 0
	const canAfford = walletBalance >= feePhp && feePhp > 0

	async function handlePay() {
		try {
			await payWallet.mutateAsync()
			toast.success("Certified true copy fee paid from your wallet")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not pay from wallet"))
		}
	}

	const breakdownView =
		status?.breakdown && status.breakdown.totalPhp > 0 ? (
			<div className="border-border/70 space-y-2 rounded-lg border p-3">
				<p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Fee</p>
				<MeetingFeeBreakdownView breakdown={status.breakdown} className="w-full" />
			</div>
		) : null

	if (einvoiceMode) {
		return (
			<div className={cn("space-y-4", compact ? "text-xs" : "text-sm")}>
				{breakdownView}
				<EinvoicePaymentStatus
					einvoice={status?.einvoice}
					amountDuePhp={status?.totalFeePhp ?? feePhp}
					checking={statusQ.isFetching}
					onCheckStatus={() => void statusQ.refetch()}
				/>
			</div>
		)
	}

	return (
		<div className={cn("space-y-4", compact ? "text-xs" : "text-sm")}>
			{status?.breakdown && status.breakdown.totalPhp > 0 ? (
				<div className="border-border/70 space-y-2 rounded-lg border p-3">
					<p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Fee</p>
					<MeetingFeeBreakdownView breakdown={status.breakdown} className="w-full" />
				</div>
			) : (
				<p className="text-lg font-semibold tabular-nums">{formatFeePhp(feePhp)}</p>
			)}

			<div className="flex items-center justify-between gap-3 text-xs">
				<span className="text-muted-foreground">Wallet balance</span>
				<span className="text-foreground font-medium tabular-nums">
					{formatFeePhp(walletBalance)}
				</span>
			</div>

			{!canAfford ? (
				<p className="text-destructive text-xs leading-relaxed" role="alert">
					Insufficient wallet balance. Top up your QLegal Wallet, then pay this quote.
				</p>
			) : null}

			<Button
				type="button"
				size="sm"
				className="w-full"
				disabled={!canAfford || payWallet.isPending}
				onClick={() => void handlePay()}
			>
				{payWallet.isPending
					? "Paying…"
					: !canAfford
						? `Need ${formatFeePhp(feePhp)} to pay`
						: `Pay ${formatFeePhp(feePhp)} from wallet`}
			</Button>
		</div>
	)
}
