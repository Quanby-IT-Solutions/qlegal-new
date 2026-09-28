"use client"

import Link from "next/link"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { profilePath } from "@/features/profile/lib/profile-routes"

const EINVOICE_REQUIREMENT_PATTERN = /e-invoice/i

/**
 * Shown in quote-send dialogs when the server refuses a paid quote because the ENP's Billeroo
 * company (phone + email) is incomplete — clients are billed through e-Snapped e-invoices.
 */
export function QuoteEinvoiceRequirementNotice({ error }: { error: unknown }) {
	const profileQ = useAuthProfileMeQuery()
	if (!error) return null
	const message = getOrpcMutationErrorMessage(error, "")
	if (!EINVOICE_REQUIREMENT_PATTERN.test(message)) return null

	return (
		<Alert variant="destructive">
			<AlertTitle>Complete your profile to send paid quotes</AlertTitle>
			<AlertDescription className="space-y-1 text-left text-xs leading-relaxed">
				<p>{message}</p>
				<Link
					href={profilePath(profileQ.data?.role ?? "enp")}
					className="font-medium underline underline-offset-2"
				>
					Go to Profile
				</Link>
			</AlertDescription>
		</Alert>
	)
}
