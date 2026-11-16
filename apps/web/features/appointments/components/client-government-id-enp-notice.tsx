export const CLIENT_GOVERNMENT_ID_HOLD_MESSAGE =
	"Paused until the client completes identity verification again. The quote and appointment stay in place."

type ClientGovernmentIdState =
	| "current"
	| "expiring"
	| "expires_today"
	| "grace"
	| "expired"
	| "pending_review"
	| "rejected"
	| null
	| undefined

export function clientGovernmentIdEnpCopy(input: {
	state: ClientGovernmentIdState
	validUntil?: string | null
	daysRemaining?: number | null
	held?: boolean
}): string | null {
	const until = input.validUntil ? ` Valid until ${input.validUntil}.` : ""
	switch (input.state) {
		case "expires_today":
			return `The client's government ID expires today.${until}`
		case "expiring":
			return input.daysRemaining === 1
				? `The client's government ID expires in 1 calendar day.${until}`
				: `The client's government ID expires in ${input.daysRemaining ?? "a few"} calendar days.${until}`
		case "grace":
			return `The client's government ID has expired and is inside the grace period.${until}`
		case "expired":
			return `The client's government ID has expired. New quotes and new sessions are paused until they verify again.${until}`
		case "pending_review":
			return "The client's government ID has no expiry date and is waiting for manual review. New notarization requests stay paused."
		case "rejected":
			return "The client's government ID was not accepted because it has no expiry date. They need to verify again."
		default:
			return input.held ? CLIENT_GOVERNMENT_ID_HOLD_MESSAGE : null
	}
}

export function ClientGovernmentIdEnpNotice(input: {
	state: ClientGovernmentIdState
	validUntil?: string | null
	daysRemaining?: number | null
	held?: boolean
}) {
	const copy = clientGovernmentIdEnpCopy(input)
	if (!copy) return null
	return (
		<div
			role="status"
			className="border-border bg-muted/40 rounded-lg border px-3 py-2 text-sm leading-relaxed"
		>
			{copy}
		</div>
	)
}
