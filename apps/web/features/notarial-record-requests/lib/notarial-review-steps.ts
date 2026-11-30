import type {
	NotarialRecordRequestDetail,
	NotarialRecordRequestKind,
	NotarialRecordRequestStatus,
} from "@repo/contracts"

/** RON-146: the ENP decisions offered for a request in its current status. */
export type EnpReviewPanel =
	| "inspection_review"
	| "reproduction_accept"
	| "fee_quote"
	| "confirm_payment"
	| "start_verification"
	| "reproduction_decision"
	| "inspection_fulfilment"
	| "reproduction_release"
	| "none"

export function enpReviewPanel(
	request: Pick<NotarialRecordRequestDetail, "kind" | "status" | "review">
): EnpReviewPanel {
	const { kind, status, review } = request
	if (kind === "inspection") {
		if (status === "approved_scheduled") return "inspection_fulfilment"
		// RON-158: an inspection fee is quoted, paid directly and confirmed like reproduction.
		if (status === "awaiting_payment") {
			return review.fee?.paymentSubmittedAt ? "confirm_payment" : "none"
		}
		return status === "received" ||
			status === "under_review" ||
			status === "pending_requirements" ||
			status === "paid"
			? "inspection_review"
			: "none"
	}
	switch (status) {
		case "received":
			return "reproduction_accept"
		case "accepted":
			return "fee_quote"
		case "awaiting_payment":
			return review.fee?.paymentSubmittedAt ? "confirm_payment" : "none"
		case "paid":
			return "start_verification"
		case "under_verification":
			return "reproduction_decision"
		case "approved":
			return "reproduction_release"
		// RON-161: "Made available for inspection" runs the inspection fulfilment.
		case "approved_scheduled":
			return "inspection_fulfilment"
		default:
			return "none"
	}
}

/** RON-146: what happens next, worded for whoever is looking at the request. */
export function notarialNextStep(
	kind: NotarialRecordRequestKind,
	status: NotarialRecordRequestStatus,
	role: NotarialRecordRequestDetail["viewerRole"],
	paymentSubmitted = false,
	fulfilment?: Pick<
		NotarialRecordRequestDetail["review"]["fulfilment"],
		"attendanceConfirmedAt" | "inspectionEntrySignedAt" | "releaseMode"
	>
): string | null {
	const enp = role !== "principal"
	if (kind === "inspection") {
		switch (status) {
			case "received":
				return enp
					? "Open the request to start the review."
					: "Waiting for the notary to review your request."
			case "under_review":
				return enp
					? "Approve, decline, or ask for additional requirements."
					: "The notary is reviewing your request."
			case "pending_requirements":
				return enp
					? "Waiting for the principal to submit the missing requirements."
					: "The notary needs more from you. Submit the additional requirements below."
			case "awaiting_payment":
				if (paymentSubmitted) {
					return enp
						? "The principal sent a payment for the inspection fee. Check it and confirm."
						: "Payment submitted. Waiting for the notary to confirm it."
				}
				return enp
					? "Waiting for the principal to pay the inspection fee."
					: "Pay the inspection fee below and submit your payment reference and proof."
			case "paid":
				return enp
					? "Inspection fee paid. Approve and schedule the inspection, or decline."
					: "Payment confirmed. The notary will schedule your inspection."
			case "approved_scheduled":
				return scheduledInspectionStep(enp, fulfilment)
			default:
				return null
		}
	}
	switch (status) {
		case "received":
			return enp
				? "Accept the request (1 Qredit is charged to you) or return it."
				: "Waiting for the notary to accept your request."
		case "accepted":
			return enp
				? "Send the reproduction fee and payment instructions."
				: "The notary accepted your request and will send the fee."
		case "awaiting_payment":
			if (paymentSubmitted) {
				return enp
					? "The principal sent a payment. Check it and confirm."
					: "Payment submitted. Waiting for the notary to confirm it."
			}
			return enp
				? "Waiting for the principal to pay."
				: "Pay the fee below and submit your payment reference and proof."
		case "paid":
			return enp
				? "Payment confirmed. Start verifying the record."
				: "Payment confirmed. The notary will verify the record next."
		case "under_verification":
			return enp
				? "Approve the reproduction or send a Notice of Unable to Verify."
				: "The notary is verifying the record."
		case "unable_to_verify":
			return enp
				? "Waiting for the principal to send the additional information."
				: "The notary could not verify the record. Send the information they asked for below."
		case "approved":
			if (fulfilment?.releaseMode === "inspection") {
				return enp
					? "Approved and made available for inspection. Schedule the inspection."
					: "Approved. The notary will schedule your inspection of the copy."
			}
			return enp
				? "Approved. Release the reproduction to the principal."
				: "Approved. The notary will release the reproduction."
		case "approved_scheduled":
			return scheduledInspectionStep(enp, fulfilment)
		case "released":
			if (enp) return null
			if (fulfilment?.releaseMode === "inspection") return "Released. Your inspection is complete."
			return fulfilment?.releaseMode === "electronic"
				? "Your copy is ready. Download it below."
				: "Released. Follow the release instructions below."
		default:
			return null
	}
}

/** RON-147 / RON-161: a scheduled inspection (inspection request or reproduction for inspection). */
function scheduledInspectionStep(
	enp: boolean,
	fulfilment?: Pick<
		NotarialRecordRequestDetail["review"]["fulfilment"],
		"attendanceConfirmedAt" | "inspectionEntrySignedAt"
	>
): string {
	if (enp) {
		if (fulfilment?.inspectionEntrySignedAt) {
			return "The requester signed the inspection entry. Record the outcome."
		}
		return fulfilment?.attendanceConfirmedAt
			? "The requester confirmed attendance. Hold the inspection, then record the outcome."
			: "Inspection is scheduled. Waiting for the requester to confirm attendance."
	}
	if (!fulfilment?.attendanceConfirmedAt) {
		return "Your inspection is scheduled. Confirm your attendance below."
	}
	return fulfilment.inspectionEntrySignedAt
		? "Inspection entry signed. The notary will record the outcome."
		: "At the end of the inspection, sign the inspection entry below."
}

/** RON-146: the principal answers requirements (inspection) or Unable to Verify (reproduction). */
export function principalCanSubmitInfo(
	kind: NotarialRecordRequestKind,
	status: NotarialRecordRequestStatus
): boolean {
	return (
		(kind === "inspection" && status === "pending_requirements") ||
		(kind === "reproduction" && status === "unable_to_verify")
	)
}

export function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}
