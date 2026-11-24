"use client"

import Link from "next/link"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useEsnappedAccountStatusQuery } from "@/features/profile/api/esnapped-account.hooks"
import { profilePath } from "@/features/profile/lib/profile-routes"

const EINVOICE_REQUIREMENT_PATTERN = /e-invoice|e-snapped/i
const ESNAPPED_NOT_CONNECTED_MESSAGE =
	"Add your e-Snapped credentials in your Profile before sending quotes."

/**
 * True when a paid quote can't be sent because the ENP hasn't connected a working e-Snapped
 * account. Pass `requiresInvoice: false` for ₱0 or cash quotes, which are never invoiced.
 */
export function useEsnappedQuoteBlocked(requiresInvoice = true): boolean {
	const statusQ = useEsnappedAccountStatusQuery()
	const data = statusQ.data
	return requiresInvoice && Boolean(data?.enabled) && data?.status !== "connected"
}

/**
 * Shown in quote-send dialogs when a paid quote can't be invoiced: no connected e-Snapped
 * account (`blocked`), or the server refused because the ENP's Billeroo company is incomplete.
 */
export function QuoteEinvoiceRequirementNotice({
	error,
	blocked = false,
}: {
	error: unknown
	blocked?: boolean
}) {
	const profileQ = useAuthProfileMeQuery()
	const errorMessage = error ? getOrpcMutationErrorMessage(error, "") : ""
	const message = EINVOICE_REQUIREMENT_PATTERN.test(errorMessage)
		? errorMessage
		: blocked
			? ESNAPPED_NOT_CONNECTED_MESSAGE
			: null
	if (!message) return null
	const esnapped = /e-snapped/i.test(message)

	return (
		<Alert className="border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200">
			<AlertTitle>
				{esnapped
					? "Connect e-Snapped to send paid quotes"
					: "Complete your profile to send paid quotes"}
			</AlertTitle>
			<AlertDescription className="space-y-1 text-left text-xs leading-relaxed text-blue-700 dark:text-blue-300">
				<p>{message}</p>
				<Link
					href={profilePath(
						profileQ.data?.role ?? "enp",
						esnapped ? { focus: "esnapped" } : undefined
					)}
					className="font-medium underline underline-offset-2"
				>
					{esnapped ? "Add your e-Snapped credentials in Profile" : "Go to Profile"}
				</Link>
			</AlertDescription>
		</Alert>
	)
}
