"use client"

import * as React from "react"
import { toast } from "sonner"

import { useWalletTopUpReturnFromAltPayNet } from "@/features/appointments/api/wallet.hooks"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

/**
 * Mount on /book-appointments — AltPayNet wallet top-up callback lands here
 * (`tlpeWalletTopUpCallbackUrl`), not on /profile where ClientWalletBanner lives.
 */
export function WalletTopUpReturnHandler() {
	useWalletTopUpReturnFromAltPayNet({
		onPaid: status => {
			const credited =
				typeof status.availableBalancePhp === "number"
					? ` Balance is now ${formatPhp(status.availableBalancePhp)}.`
					: ""
			toast.success(`Wallet topped up by ${formatPhp(status.amountPhp)}.${credited}`)
		},
	})
	return null
}
