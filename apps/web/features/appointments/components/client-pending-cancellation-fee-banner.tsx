"use client"

import type { Route } from "next"
import Link from "next/link"

import {
	cancellationFeeTokensForClient,
	type ClientPendingCancellationFee,
} from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function formatFeeTokens(amountPhp: number, count: number): string {
	const tokens = cancellationFeeTokensForClient(amountPhp)
	const tokenLabel = `${tokens.toLocaleString("en-PH")} token${tokens === 1 ? "" : "s"}`
	if (count > 1) {
		return `${tokenLabel} (${formatPhp(amountPhp)}) across ${count} cancellation fees`
	}
	return `${tokenLabel} (${formatPhp(amountPhp)}) cancellation fee`
}

export function ClientPendingCancellationFeeBanner({
	fee,
}: {
	fee: ClientPendingCancellationFee | null | undefined
}) {
	if (!fee || fee.amountPhp <= 0) return null

	const feeLabel = formatFeeTokens(fee.amountPhp, fee.count)

	return (
		<Alert className="border-amber-200 bg-amber-50/80 dark:border-amber-900 dark:bg-amber-950/30">
			<AlertTitle className="text-amber-950 dark:text-amber-100">
				Pending cancellation fee
			</AlertTitle>
			<AlertDescription className="space-y-3">
				<p className="text-muted-foreground text-sm leading-relaxed">
					You have a {feeLabel} that will be added to your next booking quote when you pay. It is not
					taken from your tokens now.
				</p>
				<Link
					href={"/book-appointments" as Route}
					className={cn(buttonVariants({ size: "sm", variant: "outline" }), "w-fit")}
				>
					Book next appointment
				</Link>
			</AlertDescription>
		</Alert>
	)
}
