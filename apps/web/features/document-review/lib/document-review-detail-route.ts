import type { Route } from "next"

import type { DocumentReviewRequest } from "@repo/contracts"

const TERMINAL_UPLOAD_STATUSES = new Set<DocumentReviewRequest["status"]>([
	"cancelled",
	"declined",
	"rejected",
])

export function resolveDocumentReviewDetailHref(request: DocumentReviewRequest): Route | null {
	if (TERMINAL_UPLOAD_STATUSES.has(request.status)) return null

	if (
		request.status === "approved" &&
		request.approvedPath === "meeting" &&
		request.approvedAppointmentId
	) {
		return `/appointments/${request.approvedAppointmentId}` as Route
	}

	return `/upload-document/${request.id}` as Route
}

export function resolveCreatedDocumentReviewRedirectHref(
	request: Pick<DocumentReviewRequest, "id">
): Route {
	return `/upload-document/${request.id}` as Route
}
