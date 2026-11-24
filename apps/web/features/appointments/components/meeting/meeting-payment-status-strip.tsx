"use client"

import type { MeetingPaymentStatus } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

function formatPhp(amountPhp: number): string {
	return `₱${amountPhp.toLocaleString("en-PH")}`
}

export function MeetingPaymentStatusStrip({
	paymentStatus,
	role,
	className,
}: {
	paymentStatus: MeetingPaymentStatus
	role: "client" | "enp"
	className?: string
}) {
	if (!paymentStatus.required || paymentStatus.totalFeePhp <= 0) return null

	const paid = paymentStatus.paid
	const creditPaid =
		(paymentStatus.tokenCreditAppliedTokens ?? 0) > 0 ||
		(paymentStatus.tokenCreditAppliedPhp ?? 0) > 0
	const amountDuePhp =
		typeof paymentStatus.amountDuePhp === "number"
			? paymentStatus.amountDuePhp
			: paymentStatus.totalFeePhp
	const creditAppliedPhp = Math.max(0, Math.floor(paymentStatus.tokenCreditAppliedPhp ?? 0))
	const cashDue = !paid && paymentStatus.bookingPaymentMethod === "cash"
	const billedSettlement = paymentStatus.bookingPaymentMethod === "billed"
	const waivedSettlement = paymentStatus.bookingPaymentMethod === "waived"
	const settledLook = paid || billedSettlement || waivedSettlement

	return (
		<div
			className={cn(
				"rounded-md border px-3 py-1.5 text-xs leading-snug sm:py-2 sm:leading-relaxed",
				settledLook
					? "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
					: "border-amber-500/35 bg-amber-500/10 text-amber-950 dark:text-amber-100",
				className
			)}
			role="status"
			aria-live="polite"
		>
			{billedSettlement ? (
				<p>
					<span className="font-medium">Billing arrangement</span>
					{" — "}
					settled outside the platform.
					{role === "enp" ? " You can end the session when ready." : null}
				</p>
			) : waivedSettlement ? (
				<p>
					<span className="font-medium">Pro bono / waived</span>
					{" — "}
					quote fees are locked for this session.
					{role === "enp" ? " You can end the session when ready." : null}
				</p>
			) : paid ? (
				<p className="font-medium">
					{role === "enp" ? (
						creditPaid ? (
							<>
								Client payment received ({formatPhp(creditAppliedPhp)} credit applied). You can end
								the session when ready.
							</>
						) : (
							<>Client payment received. You can end the session when ready.</>
						)
					) : creditPaid ? (
						<>Payment complete ({formatPhp(creditAppliedPhp)} credit applied).</>
					) : (
						<>Payment complete.</>
					)}
				</p>
			) : cashDue && role === "enp" ? (
				<p>
					<span className="font-medium">Cash payment</span>
					{" — "}
					{formatPhp(amountDuePhp)}. The client pays you in cash. No online payment.
				</p>
			) : cashDue ? (
				<p>
					<span className="font-medium">Pay {formatPhp(amountDuePhp)} in cash</span> to your notary.
					No online payment.
				</p>
			) : role === "enp" ? (
				<p>
					<span className="font-medium">Awaiting client payment</span>
					{" — "}
					{formatPhp(amountDuePhp)} due (Payment tab on the client&apos;s screen).
				</p>
			) : (
				<p>
					<span className="font-medium">Payment required:</span> {formatPhp(amountDuePhp)}. Open the
					Payment tab to pay online.
				</p>
			)}
		</div>
	)
}
