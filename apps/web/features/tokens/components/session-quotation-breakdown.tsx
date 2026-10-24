"use client"

import { cn } from "@/core/lib/utils"
import { computeQuotationPesoPreview } from "@/features/tokens/lib/session-quotation-math"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

function formatPhp(amountPhp: number): string {
	return `₱${amountPhp.toLocaleString("en-PH")}`
}

export type SessionQuotationBreakdownLine = {
	label: string
	tokens: number
}

function PesoRow({
	label,
	amountPhp,
	hint,
	className,
	emphasize,
	rightAlignLabel,
}: {
	label: string
	amountPhp: number
	hint?: string
	className?: string
	emphasize?: boolean
	rightAlignLabel?: boolean
}) {
	return (
		<div
			className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 text-sm", className)}
		>
			<span
				className={cn(
					"min-w-0 leading-snug",
					emphasize ? "font-semibold" : "text-muted-foreground",
					rightAlignLabel && "text-right"
				)}
			>
				{label}
				{hint ? <span className="mt-0.5 block text-[0.625rem]">{hint}</span> : null}
			</span>
			<span
				className={cn("shrink-0 text-right tabular-nums", emphasize ? "font-semibold" : undefined)}
			>
				{formatPhp(amountPhp)}
			</span>
		</div>
	)
}

export function SessionQuotationBreakdown({
	qreditLines,
	qreditsConsumed,
	notarialFeePhp,
	signerCountLabel,
	isLoading,
	isError,
	availableTokens,
	tokenDebt,
	postpaidActive = false,
	isEstimate = true,
	isConsultation = false,
	showVat = true,
	/** Client review: peso table only (Platform fee = Qredit ₱ total). ENP: also shows Qredit consumption. */
	audience = "enp",
	/** Selected TLPE brand MDR (client online pay). 0 when cash or not yet chosen. */
	onlineFacilityFeePhp = 0,
	onlineFacilityHint,
	walletCreditPhp = 0,
	className,
}: {
	qreditLines: SessionQuotationBreakdownLine[]
	qreditsConsumed: number
	notarialFeePhp: number
	/** e.g. "3 signers for this session (including you and the principal)." */
	signerCountLabel?: string | null
	isLoading?: boolean
	isError?: boolean
	availableTokens?: number
	tokenDebt?: number
	/** ENP on postpaid billing: a shortfall is billed on the next statement. */
	postpaidActive?: boolean
	isEstimate?: boolean
	isConsultation?: boolean
	/** False when the quoting ENP is Non-VAT: no VAT row and no VAT in the total. */
	showVat?: boolean
	audience?: "client" | "enp"
	onlineFacilityFeePhp?: number
	/** e.g. "Card · 3%" from selected TLPE brand. */
	onlineFacilityHint?: string | null
	/** Cancellation credit auto-applied to this quote's e-invoice. */
	walletCreditPhp?: number
	className?: string
}) {
	if (isLoading) {
		return (
			<div className={cn("space-y-3", className)} aria-busy="true">
				<p className="text-muted-foreground text-xs">Loading quotation…</p>
			</div>
		)
	}

	if (isError) {
		return null
	}

	const facilityPhp = Math.max(0, Math.floor(onlineFacilityFeePhp))
	const peso = computeQuotationPesoPreview({
		notarialFeePhp,
		qreditsConsumed,
		onlineFacilityFeePhp: facilityPhp,
		vatApplicable: showVat,
	})
	const shortfall =
		availableTokens != null && qreditsConsumed > availableTokens
			? qreditsConsumed - availableTokens
			: 0
	const isClient = audience === "client"
	const creditPhp = Math.max(0, Math.floor(walletCreditPhp))
	const quoteTotalPhp = peso.totalPhp
	const appliedCreditPhp = Math.min(creditPhp, quoteTotalPhp)
	const facilityHint =
		onlineFacilityHint?.trim() ||
		(facilityPhp > 0
			? "AltPayNet facility fee for your selected payment method"
			: "Select a payment method below — facility fee updates with your choice")

	return (
		<div className={cn("space-y-4", className)} aria-label="Session quotation">
			{!isClient ? (
				<section className="space-y-2" aria-label="Qredits consumption">
					<div className="space-y-1">
						<h3 className="text-sm font-semibold">Qredits consumption</h3>
						{signerCountLabel ? (
							<p className="text-muted-foreground text-xs leading-relaxed">{signerCountLabel}</p>
						) : null}
					</div>
					{qreditLines.length > 0 ? (
						<ul className="space-y-1.5">
							{qreditLines.map((line, index) => (
								<li
									key={`${index}-${line.label}`}
									className="flex items-start justify-between gap-3 text-xs"
								>
									<span className="text-muted-foreground">{line.label}</span>
									<span className="shrink-0 font-medium tabular-nums">
										{formatQreditsLabel(line.tokens)}
									</span>
								</li>
							))}
						</ul>
					) : (
						<p className="text-muted-foreground text-xs">No Qredits for this session.</p>
					)}
					<div className="border-border flex items-center justify-between border-t pt-2 text-sm font-semibold">
						<span>Total</span>
						<span className="tabular-nums">{formatQreditsLabel(qreditsConsumed)}</span>
					</div>
					{isEstimate ? (
						<p className="text-muted-foreground text-xs leading-relaxed">
							{isConsultation
								? "Consultation sessions charge 1 Qredit for every 30 minutes. Final total uses the actual meeting length when the session ends."
								: "1 Qredit per signer (including the notary). Final total uses the signer count on the quote."}
						</p>
					) : null}
					{availableTokens != null ? (
						<p className="text-muted-foreground text-xs">
							Your balance: {formatQreditsLabel(availableTokens)}
							{tokenDebt != null && tokenDebt > 0
								? ` · ${formatQreditsLabel(tokenDebt)} debt`
								: null}
						</p>
					) : null}
					{shortfall > 0 && postpaidActive ? (
						<p className="text-muted-foreground text-xs font-medium">
							{formatQreditsLabel(shortfall)} billed on your next statement.
						</p>
					) : shortfall > 0 ? (
						<p className="text-destructive text-xs font-medium">
							{isEstimate
								? `You need ${formatQreditsLabel(shortfall)} more before you can approve or send a quote.`
								: `You may need ${formatQreditsLabel(shortfall)} more before this session ends.`}
						</p>
					) : null}
				</section>
			) : null}

			<section
				className="border-border space-y-3 rounded-lg border p-4"
				aria-label="Quotation for review"
			>
				<h3 className="text-sm font-semibold">Quotation for review</h3>
				<div className="space-y-2">
					<PesoRow
						// There is no notarial act in a consultation; the fee is for the session.
						label={isConsultation ? "Consultation fee" : "ENP notarial act fee"}
						amountPhp={peso.notarialFeePhp}
					/>
					<PesoRow
						label={isClient ? "Platform fee" : `Qredits consumed (${peso.qreditsConsumed})`}
						amountPhp={peso.qreditsFeePhp}
						hint={
							!isClient && peso.notarialFeePhp === 0 && peso.qreditsConsumed > 0
								? "Not billed to the client on a ₱0 quote. Qredits are still deducted from your wallet."
								: undefined
						}
					/>
					<div className="border-border border-t pt-2">
						<PesoRow label="Subtotal" amountPhp={peso.subtotalPhp} emphasize rightAlignLabel />
					</div>
					{isClient ? (
						<>
							<PesoRow
								label="Cash / payment facility"
								amountPhp={0}
								hint="No facility fee when paying cash"
							/>
							<PesoRow
								label="Online payment facility"
								amountPhp={peso.onlineFacilityFeePhp}
								hint={facilityHint}
							/>
						</>
					) : null}
					{showVat ? <PesoRow label="VAT (12%)" amountPhp={peso.vatPhp} /> : null}{" "}
					<div className="border-foreground/15 border-t pt-2">
						<PesoRow label="TOTAL" amountPhp={quoteTotalPhp} emphasize rightAlignLabel />
					</div>
					{appliedCreditPhp > 0 ? (
						<>
							<div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 text-sm">
								<span className="text-muted-foreground leading-snug">Wallet credit applied</span>
								<span className="shrink-0 text-right text-emerald-700 tabular-nums dark:text-emerald-300">
									-{formatPhp(appliedCreditPhp)}
								</span>
							</div>
							<PesoRow
								label="Amount due"
								amountPhp={quoteTotalPhp - appliedCreditPhp}
								emphasize
								rightAlignLabel
							/>
						</>
					) : null}
				</div>
			</section>
		</div>
	)
}
