import { toSignUserIdsFromSigningDetails } from "./review-file-signing-mode"

export type EnpReviewSigningVerdict = {
	signingMode: string | null
	signingStatusConfirmedAt: Date | string | null
	clientSigningDetails: unknown
}

/**
 * Whether the ENP has confirmed this document as pre-signed *for this signer*.
 *
 * Source of truth is the review-file row the ENP checked when quoting
 * (`signingMode` + `signingStatusConfirmedAt`), plus any per-party status the
 * ENP confirmed. The client's original upload claim is ignored when it
 * disagrees. If the ENP has not confirmed yet, this is false.
 *
 * When no review file exists (legacy / already-synced QuickSign rows), fall
 * back to {@link isPreSignedMeetingDocument}'s result.
 */
export function resolveEnpConfirmedPreSignedForSigner(args: {
	reviewFile: EnpReviewSigningVerdict | null
	isPreSignedDocument: boolean
	signerUserId: string
	clientUserId: string | null
	emailByUserId: Map<string, string>
}): boolean {
	const review = args.reviewFile
	if (review) {
		if (!review.signingStatusConfirmedAt) return false
		if (review.signingMode !== "pre_signed") return false
		const stillLive = toSignUserIdsFromSigningDetails(review.clientSigningDetails, {
			clientUserId: args.clientUserId,
			emailByUserId: args.emailByUserId,
		})
		if (stillLive.has(args.signerUserId)) return false
		return true
	}
	return args.isPreSignedDocument
}
