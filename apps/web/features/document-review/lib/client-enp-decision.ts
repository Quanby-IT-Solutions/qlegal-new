import type { DocumentReviewRequest } from "@repo/contracts"

export function assignedEnpRoleLabel(
	request: Pick<DocumentReviewRequest, "appointmentPurpose">
): "lawyer" | "notary" {
	return (request.appointmentPurpose ?? "notarization") === "consultation" ? "lawyer" : "notary"
}
