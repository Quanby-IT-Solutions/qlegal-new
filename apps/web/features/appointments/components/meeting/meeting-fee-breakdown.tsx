"use client"

import type { MeetingFeeBreakdown } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

function formatPhp(amountPhp: number): string {
	return `₱${amountPhp.toLocaleString("en-PH")}`
}

function BreakdownRow({
	label,
	amountPhp,
	hint,
	className,
}: {
	label: string
	amountPhp: number
	hint?: string
	className?: string
}) {
	return (
		<div className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3", className)}>
			<span className="text-muted-foreground min-w-0 leading-snug">
				{label}
				{hint ? <span className="mt-0.5 block text-[0.625rem]">{hint}</span> : null}
			</span>
			<span className="shrink-0 text-right tabular-nums">{formatPhp(amountPhp)}</span>
		</div>
	)
}

export function MeetingFeeBreakdownView({
	breakdown,
	isConsultation = false,
	compact = false,
	indicateBillingArrangement = false,
	billingArrangementFeePhp = null,
	className,
}: {
	breakdown: MeetingFeeBreakdown
	isConsultation?: boolean
	compact?: boolean
	/** Label a ₱0 notarial total as a billing arrangement. */
	indicateBillingArrangement?: boolean
	/** Fee already paid outside QLegal. */
	billingArrangementFeePhp?: number | null
	className?: string
}) {
	const enpFeeLabel = isConsultation ? "ENP Consultation Fee" : "ENP notarial act fee"
	const feeRows: { label: string; amountPhp: number; hint?: string }[] = [
		{ label: enpFeeLabel, amountPhp: breakdown.notarialFeePhp },
		...(breakdown.qreditsFeePhp > 0
			? [
					{
						label: "Platform fee",
						amountPhp: breakdown.qreditsFeePhp,
					},
				]
			: []),
		{
			label: "Processing fee",
			amountPhp: breakdown.processingFeePhp,
			hint: breakdown.processingFeeLabel ?? "AltPayNet MDR",
		},
		{ label: "VAT (12%)", amountPhp: breakdown.vatPhp },
	]

	return (
		<div
			className={cn("space-y-2 text-xs", compact ? "text-[0.6875rem]" : "text-xs", className)}
			aria-label="Session fee breakdown"
		>
			{(feeRows.some(row => row.amountPhp > 0)
				? feeRows.filter(row => row.amountPhp > 0)
				: [
						{
							label: enpFeeLabel,
							amountPhp: breakdown.notarialFeePhp,
							hint: indicateBillingArrangement ? "Billing arrangement" : undefined,
						},
					]
			).map(row => (
				<BreakdownRow key={row.label} label={row.label} amountPhp={row.amountPhp} hint={row.hint} />
			))}
			{typeof billingArrangementFeePhp === "number" && billingArrangementFeePhp > 0 ? (
				<BreakdownRow label="Billing arrangement" amountPhp={billingArrangementFeePhp} />
			) : null}
			<div
				className={cn(
					"border-foreground/15 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 border-t pt-2",
					compact && "pt-1.5"
				)}
			>
				<span className="text-foreground text-xs font-semibold tracking-wide uppercase">Total</span>
				<span
					className={cn("text-right font-semibold tabular-nums", compact ? "text-sm" : "text-base")}
				>
					{formatPhp(breakdown.totalPhp)}
				</span>
			</div>
		</div>
	)
}
