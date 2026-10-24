import type { DocumentReviewRequest } from "@repo/contracts"

type EnpDecisionRequest = Pick<
	DocumentReviewRequest,
	"status" | "initiatedBy" | "clientAcceptedEnpAt" | "enpId" | "appointmentPurpose"
>

/** Client-initiated upload an ENP has approved, still waiting for the client to accept them. */
export function clientMustDecideAssignedEnp(request: EnpDecisionRequest): boolean {
	return (
		request.status === "pending" &&
		(request.initiatedBy ?? "client") !== "enp" &&
		!request.clientAcceptedEnpAt &&
		Boolean(request.enpId)
	)
}

export function assignedEnpRoleLabel(
	request: Pick<DocumentReviewRequest, "appointmentPurpose">
): "lawyer" | "notary" {
	return (request.appointmentPurpose ?? "notarization") === "consultation" ? "lawyer" : "notary"
}
