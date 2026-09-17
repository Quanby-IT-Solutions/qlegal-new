"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { WALLET_REFUND_MIN_PHP } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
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
import { orpc } from "@/services/orpc/client"
import {
	useRequestWalletRefundMutation,
	useWalletLedgerQuery,
	useWalletQuery,
	useWalletTopUpReturnFromAltPayNet,
} from "@/features/appointments/api/wallet.hooks"
import { WalletTopUpDialog } from "@/features/appointments/components/wallet-top-up-dialog"
import {
	activeWalletBalanceSources,
	formatWalletLedgerDate,
	walletLedgerEntryLabel,
} from "@/features/appointments/lib/wallet-ledger-display"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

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

function WalletCardChip({ className }: { className?: string }) {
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

export function ClientWalletBanner({
	fallbackBalancePhp,
}: {
	/** Optional PHP from appointment list; primary source is useWalletQuery. */
	fallbackBalancePhp?: number | null
} = {}) {
	const queryClient = useQueryClient()
	const walletQ = useWalletQuery()
	const refund = useRequestWalletRefundMutation()

	const [refundOpen, setRefundOpen] = React.useState(false)
	const [amountInput, setAmountInput] = React.useState("")
	const [historyOpen, setHistoryOpen] = React.useState(false)
	const [topUpOpen, setTopUpOpen] = React.useState(false)

	const walletLedgerQ = useWalletLedgerQuery(historyOpen, 50)

	const balancePhp = Math.max(
		0,
		Math.floor(
			walletQ.data?.availableBalancePhp ??
				(typeof fallbackBalancePhp === "number" ? fallbackBalancePhp : 0)
		)
	)
	const pendingRefundPhp = walletQ.data?.pendingRefundPhp ?? 0
	const canRequestRefund = balancePhp >= WALLET_REFUND_MIN_PHP
	const ledger = walletLedgerQ.data?.items ?? []
	const activeSources = activeWalletBalanceSources(ledger)

	async function refreshWalletQueries() {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: ["wallet"] }),
			queryClient.invalidateQueries({ queryKey: api.appointment.list.key() }),
		])
		void walletQ.refetch()
	}

	useWalletTopUpReturnFromAltPayNet({
		onIntent: () => {
			setTopUpOpen(true)
		},
		onPaid: () => {
			void refreshWalletQueries()
		},
	})

	function openRefundDialog() {
		setAmountInput(String(balancePhp))
		setRefundOpen(true)
	}

	function submitRefund() {
		const amountPhpRefund = parseRefundAmountPhp(amountInput)
		if (amountPhpRefund === null) {
			toast.error(`Enter at least ${formatPhp(WALLET_REFUND_MIN_PHP)}`)
			return
		}
		if (amountPhpRefund > balancePhp) {
			toast.error(`Refund cannot exceed ${formatPhp(balancePhp)}`)
			return
		}

		refund.mutate(amountPhpRefund, {
			onSuccess: result => {
				toast.success(
					`Refund of ${formatPhp(result.requestedPhp)} requested — pending admin approval`
				)
				setRefundOpen(false)
				void refreshWalletQueries()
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
						"aspect-[1.586/1] text-primary-foreground shadow-lg",
						"from-primary via-primary to-accent bg-linear-to-br",
						"transition-transform duration-300 ease-out hover:-translate-y-0.5 hover:shadow-xl"
					)}
				>
					<div
						aria-hidden
						className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full bg-white/15 blur-2xl"
					/>
					<div
						aria-hidden
						className="bg-accent/40 pointer-events-none absolute -bottom-20 -left-8 size-40 rounded-full blur-3xl"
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
								<p className="font-poppins text-sm font-semibold tracking-wide">Wallet</p>
							</div>
							<ContactlessMark />
						</div>

						<div className="flex items-end justify-between gap-3">
							<WalletCardChip />
							<div className="text-right">
								<p className="font-montserrat text-[0.65rem] tracking-wider text-white/65 uppercase">
									Available
								</p>
								<p className="font-poppins text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
									{formatPhp(balancePhp)}
								</p>
							</div>
						</div>

						<div className="flex items-end justify-between gap-2">
							<p className="font-montserrat max-w-[11rem] text-[0.65rem] leading-snug text-white/70">
								Prepaid peso balance
							</p>
							{pendingRefundPhp > 0 ? (
								<p className="font-montserrat text-right text-[0.65rem] text-amber-100/90">
									{formatPhp(pendingRefundPhp)} refund pending
								</p>
							) : null}
						</div>
					</div>
				</article>

				<div className="flex min-w-0 flex-1 flex-col justify-center gap-3 py-1">
					<div>
						<h2 className="font-poppins text-lg font-semibold tracking-tight">
							Your QLegal Wallet
						</h2>
						<p className="text-muted-foreground font-montserrat mt-1 text-sm leading-relaxed">
							Use prepaid peso for notarization quotes and document upload upgrades. Top up anytime
							via AltPayNet.
						</p>
						{activeSources.length > 0 ? (
							<p className="text-muted-foreground mt-2 text-xs">
								Balance from: {activeSources.join(" · ")}
							</p>
						) : null}
					</div>
					<div className="flex flex-wrap gap-2">
						<Button type="button" onClick={() => setTopUpOpen(true)}>
							Top up
						</Button>
						<Button
							type="button"
							variant="outline"
							className="border-primary/25"
							disabled={!canRequestRefund}
							onClick={openRefundDialog}
						>
							Request refund
						</Button>
						<Button type="button" variant="ghost" onClick={() => setHistoryOpen(true)}>
							View history
						</Button>
					</div>
				</div>
			</div>

			<Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
				<DialogContent className="max-h-[85vh] overflow-hidden p-0 sm:max-w-lg">
					<div className="border-border/70 from-primary/[0.08] via-background to-background relative overflow-hidden border-b bg-linear-to-br px-5 pt-5 pb-4 sm:px-6">
						<div
							aria-hidden
							className="bg-primary/15 pointer-events-none absolute -top-16 -right-10 size-40 rounded-full blur-3xl"
						/>
						<DialogHeader className="relative text-left">
							<DialogTitle className="font-poppins">Wallet history</DialogTitle>
							<DialogDescription className="font-montserrat">
								Recent peso wallet ledger entries.
							</DialogDescription>
						</DialogHeader>
					</div>
					<div className="max-h-[min(60vh,28rem)] overflow-y-auto px-5 py-3 sm:px-6">
						{walletLedgerQ.isLoading ? (
							<p className="text-muted-foreground text-sm">Loading…</p>
						) : ledger.length === 0 ? (
							<p className="text-muted-foreground text-sm">No wallet activity yet.</p>
						) : (
							<ul className="divide-border divide-y">
								{ledger.map(entry => (
									<li key={entry.id} className="flex items-start justify-between gap-3 py-2.5">
										<div className="min-w-0">
											<p className="text-sm font-medium">{walletLedgerEntryLabel(entry.entryType)}</p>
											<p className="text-muted-foreground text-xs">
												{formatWalletLedgerDate(entry.createdAt)}
											</p>
										</div>
										<p
											className={cn(
												"shrink-0 text-sm font-semibold tabular-nums",
												entry.amountPhp >= 0
													? "text-emerald-700 dark:text-emerald-300"
													: "text-foreground"
											)}
										>
											{entry.amountPhp >= 0 ? "+" : ""}
											{formatPhp(entry.amountPhp)}
										</p>
									</li>
								))}
							</ul>
						)}
					</div>
					<DialogFooter className="border-border/70 border-t px-5 py-4 sm:px-6">
						<Button type="button" variant="outline" onClick={() => setHistoryOpen(false)}>
							Close
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={refundOpen} onOpenChange={setRefundOpen}>
				<DialogContent className="overflow-hidden p-0 sm:max-w-md">
					<div className="border-border/70 from-primary/[0.08] via-background to-background relative overflow-hidden border-b bg-linear-to-br px-5 pt-5 pb-4 sm:px-6">
						<div
							aria-hidden
							className="bg-primary/15 pointer-events-none absolute -top-16 -right-10 size-40 rounded-full blur-3xl"
						/>
						<DialogHeader className="relative text-left">
							<DialogTitle className="font-poppins">Request refund</DialogTitle>
							<DialogDescription className="font-montserrat">
								Request a cash refund of unused wallet balance (minimum{" "}
								{formatPhp(WALLET_REFUND_MIN_PHP)}). An admin must approve before funds leave your
								wallet.
							</DialogDescription>
						</DialogHeader>
					</div>
					<div className="space-y-2 px-5 py-4 sm:px-6">
						<Label htmlFor="wallet-refund-amount">Amount (PHP)</Label>
						<Input
							id="wallet-refund-amount"
							inputMode="numeric"
							value={amountInput}
							onChange={e => setAmountInput(e.target.value)}
							placeholder={String(balancePhp)}
						/>
						<p className="text-muted-foreground text-xs">
							Available: {formatPhp(balancePhp)}
							{pendingRefundPhp > 0
								? ` · ${formatPhp(pendingRefundPhp)} already pending approval`
								: null}
						</p>
					</div>
					<DialogFooter className="border-border/70 border-t px-5 py-4 sm:px-6">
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

			<WalletTopUpDialog
				open={topUpOpen}
				onOpenChange={setTopUpOpen}
				onPaid={() => {
					toast.success("Wallet topped up")
					void refreshWalletQueries()
				}}
			/>
		</section>
	)
}
