"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { toast } from "sonner"

import {
	CLIENT_TOKEN_PHP_PER_TOKEN,
	WALLET_REFUND_MIN_PHP,
	type ClientSavedPaymentCredit,
} from "@repo/contracts"

import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	useTokenBalanceQuery,
	useTokenLedgerQuery,
} from "@/features/tokens/api/tokens.hooks"
import {
	activeTokenCreditSources,
	formatTokenLedgerDate,
	tokenLedgerEntryLabel,
} from "@/features/tokens/lib/token-ledger-display"

import { useRequestWalletRefundMutation, useWalletQuery } from "../api/wallet.hooks"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function parseRefundAmountPhp(raw: string): number | null {
	const trimmed = raw.trim().replace(/,/g, "")
	if (!trimmed) return null
	const n = Number.parseInt(trimmed, 10)
	if (!Number.isFinite(n) || n < WALLET_REFUND_MIN_PHP) return null
	return n
}

function TokenCardChip({ className }: { className?: string }) {
	return (
		<div
			aria-hidden
			className={cn(
				"relative h-9 w-11 overflow-hidden rounded-md border border-white/25",
				"bg-linear-to-br from-amber-200/90 via-amber-300/80 to-amber-500/70",
				className
			)}
		>
			<div className="absolute inset-x-0 top-1/3 h-px bg-amber-700/25" />
			<div className="absolute inset-x-0 top-2/3 h-px bg-amber-700/25" />
			<div className="absolute inset-y-0 left-1/3 w-px bg-amber-700/25" />
			<div className="absolute inset-y-0 left-2/3 w-px bg-amber-700/25" />
		</div>
	)
}

function ContactlessMark({ className }: { className?: string }) {
	return (
		<svg
			aria-hidden
			viewBox="0 0 24 24"
			fill="none"
			className={cn("size-6 text-white/70", className)}
		>
			<path
				d="M8 8.5c2.2 2.1 2.2 4.9 0 7"
				stroke="currentColor"
				strokeWidth="1.6"
				strokeLinecap="round"
			/>
			<path
				d="M11 6.5c3.2 3 3.2 8 0 11"
				stroke="currentColor"
				strokeWidth="1.6"
				strokeLinecap="round"
			/>
			<path
				d="M14 4.5c4.2 4 4.2 11 0 15"
				stroke="currentColor"
				strokeWidth="1.6"
				strokeLinecap="round"
			/>
		</svg>
	)
}

export function ClientSavedPaymentCreditBanner({
	credit,
}: {
	credit: ClientSavedPaymentCredit | null | undefined
}) {
	const refund = useRequestWalletRefundMutation()
	const walletQ = useWalletQuery(Boolean(credit && credit.totalAmountPhp > 0))
	const tokensQ = useTokenBalanceQuery(Boolean(credit && credit.totalAmountPhp > 0))
	const [refundOpen, setRefundOpen] = React.useState(false)
	const [amountInput, setAmountInput] = React.useState("")
	const [historyOpen, setHistoryOpen] = React.useState(false)
	const tokenLedgerQ = useTokenLedgerQuery(
		Boolean(credit && credit.totalAmountPhp > 0 && historyOpen),
		50
	)

	if (!credit || credit.totalAmountPhp <= 0) return null

	const displayPhp =
		typeof tokensQ.data?.availableCreditPhp === "number" && tokensQ.data.availableCreditPhp > 0
			? tokensQ.data.availableCreditPhp
			: credit.totalAmountPhp
	const displayTokens =
		tokensQ.data?.availableTokens ??
		Math.floor(displayPhp / (tokensQ.data?.phpPerToken ?? CLIENT_TOKEN_PHP_PER_TOKEN))
	const legacyWalletPhp = Math.max(0, walletQ.data?.availableBalancePhp ?? 0)
	const maxRefundPhp = legacyWalletPhp > 0 ? legacyWalletPhp : 0
	const canRequestRefund = maxRefundPhp >= WALLET_REFUND_MIN_PHP
	const ledger = tokenLedgerQ.data?.items ?? []
	const activeSources = activeTokenCreditSources(ledger)

	function openRefundDialog() {
		setAmountInput(String(maxRefundPhp))
		setRefundOpen(true)
	}

	function submitRefund() {
		const amountPhp = parseRefundAmountPhp(amountInput)
		if (amountPhp === null) {
			toast.error(`Enter at least ${formatPhp(WALLET_REFUND_MIN_PHP)}`)
			return
		}
		if (amountPhp > maxRefundPhp) {
			toast.error(`Refund cannot exceed ${formatPhp(maxRefundPhp)}`)
			return
		}

		refund.mutate(amountPhp, {
			onSuccess: result => {
				toast.success(
					`Refund of ${formatPhp(result.requestedPhp)} requested — pending admin approval`
				)
				setRefundOpen(false)
			},
			onError: err => {
				toast.error(getOrpcMutationErrorMessage(err, "Could not request refund"))
			},
		})
	}

	return (
		<section className="space-y-4">
			<div className="flex flex-col gap-4 sm:flex-row sm:items-stretch sm:gap-6">
				<article
					className={cn(
						"relative isolate w-full max-w-[22rem] shrink-0 overflow-hidden rounded-2xl",
						"aspect-[1.586/1] text-white shadow-lg",
						"bg-[linear-gradient(145deg,#021a4a_0%,#0346b4_48%,#5b8dff_100%)]",
						"transition-transform duration-300 ease-out hover:-translate-y-0.5 hover:shadow-xl"
					)}
				>
					<div
						aria-hidden
						className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full bg-white/15 blur-2xl"
					/>
					<div
						aria-hidden
						className="pointer-events-none absolute -bottom-20 -left-8 size-40 rounded-full bg-[#f3b11c]/20 blur-3xl"
					/>
					<div
						aria-hidden
						className="pointer-events-none absolute inset-0 opacity-[0.12]"
						style={{
							backgroundImage:
								"repeating-linear-gradient(135deg, transparent 0 10px, rgba(255,255,255,0.35) 10px 11px)",
						}}
					/>

					<div className="relative flex h-full flex-col justify-between p-5 sm:p-6">
						<div className="flex items-start justify-between gap-3">
							<div>
								<p className="font-montserrat text-[0.65rem] tracking-[0.22em] text-white/70 uppercase">
									Quanby Legal
								</p>
								<p className="font-poppins text-sm font-semibold tracking-wide">Tokens</p>
							</div>
							<ContactlessMark />
						</div>

						<div className="flex items-end justify-between gap-3">
							<TokenCardChip />
							<div className="text-right">
								<p className="text-[0.65rem] tracking-wide text-white/65 uppercase">Available</p>
								<p className="font-poppins text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">
									{displayTokens.toLocaleString("en-PH")}
								</p>
								<p className="text-[0.65rem] text-white/65">{formatPhp(displayPhp)}</p>
							</div>
						</div>

						<div className="flex items-end justify-between gap-3">
							<p className="max-w-[12rem] text-[0.7rem] leading-snug text-white/70">
								From cancelled bookings · ready for your next quote
							</p>
							<p className="font-mono text-[0.65rem] tracking-wider text-white/55">•••• QLEGAL</p>
						</div>
					</div>
				</article>

				<div className="flex min-w-0 flex-1 flex-col justify-center gap-3">
					<div className="space-y-1.5">
						<h2 className="font-poppins text-foreground text-base font-semibold tracking-tight">
							Your token credit
						</h2>
						<p className="text-muted-foreground text-sm leading-relaxed">
							Use this balance on your next notarization quote. Cancel credits convert at ₱
							{CLIENT_TOKEN_PHP_PER_TOKEN} per token.
						</p>
						<PaymentSettlementHint
							variant="reusable"
							settlementStatus={credit.settlementStatus}
							settlementDueAt={credit.settlementDueAt}
							settledAt={credit.settledAt}
							className="text-muted-foreground text-left text-xs leading-relaxed"
						/>
					</div>
					<div className="flex flex-wrap gap-2">
						<Link
							href={"/book-appointments" as Route}
							className={cn(buttonVariants({ size: "sm" }))}
						>
							Use on a new quote
						</Link>
						{canRequestRefund ? (
							<Button
								type="button"
								size="sm"
								variant="outline"
								disabled={refund.isPending}
								onClick={openRefundDialog}
							>
								Request refund
							</Button>
						) : null}
						<Button type="button" size="sm" variant="ghost" onClick={() => setHistoryOpen(true)}>
							View history
						</Button>
						<Link
							href={"/tokens" as Route}
							className={cn(buttonVariants({ size: "sm", variant: "ghost" }))}
						>
							Buy tokens
						</Link>
					</div>
				</div>
			</div>

			<Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
				<DialogContent className="flex max-h-[min(90vh,36rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
					<DialogHeader className="border-border/60 space-y-1 border-b px-6 py-4 text-left">
						<DialogTitle>Token history</DialogTitle>
						<DialogDescription>
							See which cancelled bookings funded this balance, and recent token activity.
						</DialogDescription>
					</DialogHeader>
					<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-4">
						{tokenLedgerQ.isLoading ? (
							<p className="text-muted-foreground text-sm">Loading history…</p>
						) : tokenLedgerQ.isError ? (
							<p className="text-destructive text-sm" role="alert">
								Could not load token history.
							</p>
						) : (
							<div className="space-y-5">
								{activeSources.length > 0 ? (
									<div className="space-y-2">
										<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
											Cancel credits
										</p>
										<ul className="space-y-2">
											{activeSources.map(entry => (
												<li
													key={entry.id}
													className="bg-muted/40 flex items-start justify-between gap-3 rounded-lg border px-3 py-2.5"
												>
													<div className="min-w-0 space-y-0.5">
														<p className="text-foreground text-sm leading-snug">
															{tokenLedgerEntryLabel(entry)}
														</p>
														<p className="text-muted-foreground text-xs">
															{formatTokenLedgerDate(entry.createdAt)}
														</p>
													</div>
													<p className="text-foreground shrink-0 text-sm font-semibold tabular-nums">
														+{entry.amountTokens.toLocaleString("en-PH")} tok
													</p>
												</li>
											))}
										</ul>
									</div>
								) : null}

								<div className="space-y-2">
									<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
										Recent activity
									</p>
									{ledger.length === 0 ? (
										<p className="text-muted-foreground text-sm">No token activity yet.</p>
									) : (
										<ul className="divide-border/60 divide-y">
											{ledger.map(entry => {
												const isCredit = entry.amountTokens >= 0
												return (
													<li
														key={entry.id}
														className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
													>
														<div className="min-w-0 space-y-0.5">
															<p className="text-foreground text-sm leading-snug">
																{tokenLedgerEntryLabel(entry)}
															</p>
															<p className="text-muted-foreground text-xs">
																{formatTokenLedgerDate(entry.createdAt)}
															</p>
														</div>
														<p
															className={cn(
																"shrink-0 text-sm font-semibold tabular-nums",
																isCredit
																	? "text-emerald-700 dark:text-emerald-400"
																	: "text-foreground"
															)}
														>
															{isCredit ? "+" : "−"}
															{Math.abs(entry.amountTokens).toLocaleString("en-PH")}
														</p>
													</li>
												)
											})}
										</ul>
									)}
								</div>
							</div>
						)}
					</div>
					<DialogFooter className="border-border/60 border-t px-6 py-3">
						<Button type="button" variant="outline" onClick={() => setHistoryOpen(false)}>
							Close
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={refundOpen} onOpenChange={setRefundOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Request refund</DialogTitle>
						<DialogDescription>
							Refund unused legacy wallet balance to your original payment method. Minimum{" "}
							{formatPhp(WALLET_REFUND_MIN_PHP)}. Available: {formatPhp(maxRefundPhp)}.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-2">
						<Label htmlFor="token-refund-amount">Amount (PHP)</Label>
						<div className="relative">
							<span className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm">
								₱
							</span>
							<Input
								id="token-refund-amount"
								type="number"
								min={WALLET_REFUND_MIN_PHP}
								max={maxRefundPhp}
								step={1}
								inputMode="numeric"
								className="pl-7"
								value={amountInput}
								onChange={e => setAmountInput(e.target.value)}
								disabled={refund.isPending}
							/>
						</div>
						<div className="flex flex-wrap gap-2">
							<Button
								type="button"
								size="sm"
								variant="ghost"
								disabled={refund.isPending}
								onClick={() => setAmountInput(String(maxRefundPhp))}
							>
								Refund all ({formatPhp(maxRefundPhp)})
							</Button>
						</div>
					</div>
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							disabled={refund.isPending}
							onClick={() => setRefundOpen(false)}
						>
							Cancel
						</Button>
						<Button type="button" disabled={refund.isPending} onClick={submitRefund}>
							{refund.isPending ? "Requesting…" : "Submit refund request"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</section>
	)
}
