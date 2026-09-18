"use client"

import * as React from "react"
import { toast } from "sonner"

import type { DocumentUploadLimitMb, DocumentUploadLimitTargetMb } from "@repo/contracts"
import { normalizeDocumentUploadLimitMb, uploadLimitUpgradeOptions } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useWalletQuery } from "@/features/appointments/api/wallet.hooks"
import { WalletTopUpDialog } from "@/features/appointments/components/wallet-top-up-dialog"

import {
	usePayUploadLimitWithWalletMutation,
	useUploadLimitPaymentRealtimeSync,
	useUploadLimitPaymentStatusQuery,
} from "../api/document-review.hooks"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function UploadLimitUpgradeDialog({
	open,
	onOpenChange,
	currentLimitMb,
	onUpgraded,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	currentLimitMb: DocumentUploadLimitMb
	onUpgraded: (next: { limitMb: DocumentUploadLimitMb; paymentIntentId: string }) => void
}) {
	const options = uploadLimitUpgradeOptions(currentLimitMb)
	const [targetLimitMb, setTargetLimitMb] = React.useState<DocumentUploadLimitTargetMb | null>(
		options[0]?.targetLimitMb ?? null
	)
	const [topUpOpen, setTopUpOpen] = React.useState(false)
	const upgradedIntentRef = React.useRef<string | null>(null)

	React.useEffect(() => {
		if (!open) return
		const nextOptions = uploadLimitUpgradeOptions(currentLimitMb)
		setTargetLimitMb(nextOptions[0]?.targetLimitMb ?? null)
		upgradedIntentRef.current = null
		setTopUpOpen(false)
	}, [open, currentLimitMb])

	const statusQ = useUploadLimitPaymentStatusQuery({
		enabled: open,
		pollWhileUnpaid: false,
	})
	useUploadLimitPaymentRealtimeSync(open)
	const walletQ = useWalletQuery(open)
	const status = statusQ.data
	const payWithWallet = usePayUploadLimitWithWalletMutation()
	/** Prefer live wallet query (same source as banner); fall back to status payload. */
	const walletBalancePhp = Math.max(
		0,
		Math.floor(
			walletQ.data?.availableBalancePhp ?? status?.availableBalancePhp ?? 0
		)
	)
	const balanceReady = walletQ.isSuccess || statusQ.isSuccess
	const selectedOption = options.find(o => o.targetLimitMb === targetLimitMb) ?? null
	const paidTargetMb =
		status?.paid && status.targetLimitMb != null
			? normalizeDocumentUploadLimitMb(status.targetLimitMb)
			: null
	/** Already-paid unconsumed tier (e.g. 25MB) must not block paying for a higher tier (50MB). */
	const needsHigherPayment =
		targetLimitMb != null && (paidTargetMb == null || targetLimitMb > paidTargetMb)
	const canPayWithWallet =
		balanceReady &&
		Boolean(selectedOption) &&
		walletBalancePhp >= (selectedOption?.amountPhp ?? Number.POSITIVE_INFINITY) &&
		needsHigherPayment
	const shortfallPhp = selectedOption
		? Math.max(0, selectedOption.amountPhp - walletBalancePhp)
		: 0

	React.useEffect(() => {
		if (!open || !status?.paid || !status.paymentIntentId) return
		if (upgradedIntentRef.current === status.paymentIntentId) return
		const paidTarget =
			status.targetLimitMb != null
				? normalizeDocumentUploadLimitMb(status.targetLimitMb)
				: status.currentLimitMb
		const limitMb = paidTarget > status.currentLimitMb ? paidTarget : status.currentLimitMb
		/** Only auto-apply when the paid tier is above what the form already has. */
		if (limitMb <= currentLimitMb) return
		upgradedIntentRef.current = status.paymentIntentId
		onUpgraded({ limitMb, paymentIntentId: status.paymentIntentId })
		toast.success(`Upload limit raised to ${limitMb}MB`)
		onOpenChange(false)
	}, [
		currentLimitMb,
		onOpenChange,
		onUpgraded,
		open,
		status?.currentLimitMb,
		status?.paid,
		status?.paymentIntentId,
		status?.targetLimitMb,
	])

	const suggestedTopUpPhp = React.useMemo(() => {
		if (shortfallPhp <= 0) return 500
		const presets = [5, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000]
		return presets.find(n => n >= shortfallPhp) ?? Math.max(5, shortfallPhp)
	}, [shortfallPhp])

	return (
		<>
			<Dialog open={open} onOpenChange={onOpenChange}>
				<DialogContent className="max-w-md overflow-hidden p-0">
					<div className="border-border/70 from-primary/[0.08] via-background to-background relative overflow-hidden border-b bg-linear-to-br px-5 pt-5 pb-4 sm:px-6">
						<div
							aria-hidden
							className="bg-primary/15 pointer-events-none absolute -top-16 -right-10 size-40 rounded-full blur-3xl"
						/>
						<div
							aria-hidden
							className="bg-accent/10 pointer-events-none absolute -bottom-20 -left-8 size-36 rounded-full blur-3xl"
						/>
						<DialogHeader className="relative text-left">
							<DialogTitle className="font-poppins">Increase upload limit</DialogTitle>
							<DialogDescription className="font-montserrat">
								Your current limit for this request is {currentLimitMb}MB. Pay once from your QLegal
								Wallet to raise it for this upload only.
							</DialogDescription>
						</DialogHeader>
					</div>

					<div className="space-y-4 px-5 py-4 sm:px-6">
						{options.length === 0 ? (
							<p className="text-muted-foreground text-sm">
								You already have the maximum 50MB limit.
							</p>
						) : (
							<>
								<div className="grid gap-2">
									{options.map(option => (
										<button
											key={option.targetLimitMb}
											type="button"
											className={
												targetLimitMb === option.targetLimitMb
													? "border-primary bg-primary/5 rounded-lg border p-3 text-left shadow-sm"
													: "border-border hover:border-primary/30 hover:bg-primary/[0.03] rounded-lg border p-3 text-left"
											}
											onClick={() => setTargetLimitMb(option.targetLimitMb)}
										>
											<p className="font-poppins text-sm font-medium">
												{option.targetLimitMb}MB total · {formatPhp(option.amountPhp)}
											</p>
											<p className="text-muted-foreground font-montserrat mt-0.5 text-xs">
												{currentLimitMb}MB → {option.targetLimitMb}MB for this request
											</p>
										</button>
									))}
								</div>

								{selectedOption ? (
									<div className="border-primary/30 bg-primary/10 rounded-xl border px-3 py-2.5">
										<p className="font-poppins text-sm font-medium">
											Total due: {formatPhp(selectedOption.amountPhp)}
										</p>
										<p className="text-muted-foreground font-montserrat mt-0.5 text-xs">
											Wallet available {formatPhp(walletBalancePhp)}
										</p>
										
									</div>
								) : null}

								{!balanceReady && (walletQ.isLoading || statusQ.isLoading) ? (
									<p className="text-muted-foreground text-xs">Loading wallet balance…</p>
								) : null}
								{walletQ.isError && statusQ.isError ? (
									<p className="text-destructive text-xs" role="alert">
										{getOrpcMutationErrorMessage(
											walletQ.error ?? statusQ.error,
											"Could not load wallet balance."
										)}
									</p>
								) : null}

								{canPayWithWallet && targetLimitMb ? (
									<Button
										type="button"
										className="w-full"
										disabled={payWithWallet.isPending}
										onClick={() => {
											void payWithWallet
												.mutateAsync({ targetLimitMb })
												.then(
													result => {
														void walletQ.refetch()
														void statusQ.refetch()
														if (result.paid && result.paymentIntentId) {
															const limitMb = normalizeDocumentUploadLimitMb(
																result.targetLimitMb ?? targetLimitMb
															)
															if (
																upgradedIntentRef.current !== result.paymentIntentId &&
																limitMb > currentLimitMb
															) {
																upgradedIntentRef.current = result.paymentIntentId
																onUpgraded({
																	limitMb,
																	paymentIntentId: result.paymentIntentId,
																})
																toast.success(`Upload limit raised to ${limitMb}MB`)
																onOpenChange(false)
															}
														}
													},
													e =>
														toast.error(
															getOrpcMutationErrorMessage(e, "Could not pay with wallet.")
														)
												)
										}}
									>
										{payWithWallet.isPending
											? "Paying…"
											: `Pay with wallet · ${formatPhp(selectedOption!.amountPhp)}`}
									</Button>
								) : null}

								{!canPayWithWallet && selectedOption && needsHigherPayment && balanceReady ? (
									<div className="space-y-2">
										<p className="text-muted-foreground font-montserrat text-sm">
											{walletBalancePhp <= 0
												? `You need ${formatPhp(selectedOption.amountPhp)} in your wallet to upgrade.`
												: `Short by ${formatPhp(shortfallPhp)}. Top up your wallet, then pay from balance.`}
										</p>
										<Button
											type="button"
											className="w-full"
											variant="default"
											onClick={() => setTopUpOpen(true)}
										>
											Top up wallet
										</Button>
									</div>
								) : null}

								<div className="flex justify-end gap-2">
									<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
										Close
									</Button>
								</div>
							</>
						)}
					</div>
				</DialogContent>
			</Dialog>

			<WalletTopUpDialog
				open={topUpOpen}
				onOpenChange={setTopUpOpen}
				initialAmountPhp={suggestedTopUpPhp}
				onPaid={() => {
					toast.success("Wallet topped up")
					void walletQ.refetch()
					void statusQ.refetch()
					setTopUpOpen(false)
				}}
			/>
		</>
	)
}
