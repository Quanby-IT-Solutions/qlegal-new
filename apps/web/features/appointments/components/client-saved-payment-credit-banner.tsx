"use client"

import type { Route } from "next"
import Link from "next/link"
import { Wallet02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { ClientSavedPaymentCredit } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { buttonVariants } from "@/core/components/ui/button"
import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
import { cn } from "@/core/lib/utils"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function ClientSavedPaymentCreditBanner({
	credit,
}: {
	credit: ClientSavedPaymentCredit | null | undefined
}) {
	if (!credit || credit.totalAmountPhp <= 0) return null

	const multipleCredits = credit.totalAmountPhp > credit.amountPhp

	return (
		<Alert className="border-sky-200 bg-sky-50/80 dark:border-sky-900 dark:bg-sky-950/30">
			<HugeiconsIcon icon={Wallet02Icon} strokeWidth={2} className="text-sky-600" />
			<AlertTitle className="text-sky-900 dark:text-sky-100">
				{formatPhp(credit.totalAmountPhp)} on hold from cancelled bookings
			</AlertTitle>
			<AlertDescription className="space-y-2 text-left">
				<p className="text-muted-foreground text-xs leading-relaxed">
					{multipleCredits ? (
						<>
							You have <strong>{formatPhp(credit.totalAmountPhp)}</strong> in saved online
							payments across cancelled appointments. The most recent balance of{" "}
							<strong>{formatPhp(credit.amountPhp)}</strong> can be applied to your next quote
							first.
						</>
					) : (
						<>
							This amount is saved after a notary cancelled your appointment. It was{" "}
							<strong>not refunded</strong> and can be applied when you pay for your next quote.
						</>
					)}
				</p>
				<PaymentSettlementHint
					variant="reusable"
					settlementStatus={credit.settlementStatus}
					settlementDueAt={credit.settlementDueAt}
					settledAt={credit.settledAt}
					className="text-muted-foreground text-left text-xs leading-relaxed"
				/>
				<Link
					href={"/find-notary" as Route}
					className={cn(buttonVariants({ size: "sm", variant: "outline" }), "mt-1")}
				>
					Use on a new quote
				</Link>
			</AlertDescription>
		</Alert>
	)
}
