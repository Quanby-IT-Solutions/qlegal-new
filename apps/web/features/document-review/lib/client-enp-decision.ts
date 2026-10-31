import type { DocumentReviewRequest } from "@repo/contracts"

type EnpDecisionRequest = Pick<
	DocumentReviewRequest,
	"status" | "initiatedBy" | "clientAcceptedEnpAt" | "enpId" | "appointmentPurpose"
>

/**
 * ENP approval is final. The client is never asked to accept or deny the notary,
 * including a legacy row that is still pending with no `clientAcceptedEnpAt`.
 */
export function clientMustDecideAssignedEnp(_request: EnpDecisionRequest): boolean {
	return false
}

export function assignedEnpRoleLabel(
	request: Pick<DocumentReviewRequest, "appointmentPurpose">
): "lawyer" | "notary" {
	return (request.appointmentPurpose ?? "notarization") === "consultation" ? "lawyer" : "notary"
}
