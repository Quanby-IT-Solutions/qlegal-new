import { extractHypervergeApplicationStatus } from "./extract-hyperverge-application-status"

export type HypervergeAdminStatus =
	| "not_started"
	| "pending"
	| "in_progress"
	| "approved"
	| "rejected"
	| "needs_review"
	| "expired"
	| "manually_approved"
	| "manually_declined"

export function mapHypervergeTxnToAdminStatus(
	db: "started" | "success" | "fail" | "needs_review",
	rawJson: unknown
): HypervergeAdminStatus {
	const application = extractHypervergeApplicationStatus(rawJson)
		?.toLowerCase()
		.trim()
		.replace(/\s+/g, "_")
	if (application === "manually_approved" || application === "manuallyapproved") {
		return "manually_approved"
	}
	if (application === "manually_declined" || application === "manuallydeclined") {
		return "manually_declined"
	}

	switch (db) {
		case "started":
			return "in_progress"
		case "success":
			return "approved"
		case "fail":
			return "rejected"
		case "needs_review":
			return "needs_review"
		default:
			return "pending"
	}
}
