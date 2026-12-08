import { isRequesterOnlyParty } from "@repo/contracts"

/**
 * "I'm not a signer": true when the appointment has documents and every one tags the uploader
 * (party 0) as requester only. The booking client then does not need to join the meeting.
 * A mixed appointment stays false, since the uploader signs at least one document.
 */
export function allSigningDetailsRequesterOnly(detailsList: readonly unknown[]): boolean {
	return (
		detailsList.length > 0 &&
		detailsList.every(details =>
			isRequesterOnlyParty((details as { parties?: unknown[] } | null)?.parties?.[0])
		)
	)
}
