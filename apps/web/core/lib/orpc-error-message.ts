const GENERIC_ORPC_MESSAGES = new Set([
	"internal server error",
	"internal server error.",
	"something went wrong. please try again.",
	"cannot parse response body, please check the response body and content-type.",
	"cannot parse response body, please check the response body and content-type",
	"invalid input",
	"input validation failed",
	"validation failed",
	"bad request",
])

function isGenericMessage(message: string): boolean {
	return GENERIC_ORPC_MESSAGES.has(message.trim().toLowerCase())
}

function formatIssuePath(path: unknown): string | undefined {
	if (!Array.isArray(path) || path.length === 0) return undefined
	const labels: Record<string, string> = {
		billingCompanyId: "Billing company",
		clientTimeDecision: "Client time decision",
		consultationScheduledAt: "Meeting time",
		durationMinutes: "Consultation duration",
		externalPayment: "Payment details",
		feeRemarks: "Fee remarks",
		lineItems: "Document fees",
		paymentChannel: "Payment method",
		professionalAcknowledgmentAccepted: "Professional Acknowledgment",
		quoteFeeRemarks: "Consultation fee remarks",
		reviewerProposedSlot: "Proposed meeting time",
	}
	const last = path[path.length - 1]
	if (typeof last !== "string") return undefined
	if (last === "feeRemarks" && typeof path[path.length - 2] === "number") {
		return `Document ${Number(path[path.length - 2]) + 1} fee remarks`
	}
	return labels[last] ?? last.replace(/([A-Z])/g, " $1").replace(/^./, char => char.toUpperCase())
}

function formatIssue(issue: Record<string, unknown>): string | undefined {
	const message = typeof issue.message === "string" ? issue.message.trim() : ""
	if (!message) return undefined
	const field = formatIssuePath(issue.path)
	return field ? `${field}: ${message}` : message
}

function readNestedMessage(value: unknown): string | undefined {
	if (!value || typeof value !== "object") return undefined
	const o = value as Record<string, unknown>
	const issues = o.issues
	if (Array.isArray(issues) && issues.length > 0) {
		for (const issue of issues) {
			if (!issue || typeof issue !== "object") continue
			const message = formatIssue(issue as Record<string, unknown>)
			if (message) return message
		}
	}
	const dataIssues = (o.data as Record<string, unknown> | undefined)?.issues
	if (Array.isArray(dataIssues) && dataIssues.length > 0) {
		for (const issue of dataIssues) {
			if (!issue || typeof issue !== "object") continue
			const message = formatIssue(issue as Record<string, unknown>)
			if (message) return message
		}
	}
	const nestedError = o.error
	if (nestedError && typeof nestedError === "object") {
		const nestedMessage = readNestedMessage(nestedError)
		if (nestedMessage) return nestedMessage
	}
	if (typeof o.message === "string" && o.message.trim()) return o.message.trim()
	return undefined
}

/**
 * Best-effort message extraction from oRPC / OpenAPI fetch errors (shape varies by client).
 * Nest's `{ success:false, error:{ message } }` body is often stuffed into `data.body` when
 * the OpenAPI client cannot parse it as a native oRPC error JSON.
 */
export function getOrpcMutationErrorMessage(
	error: unknown,
	fallback = "Something went wrong. Please try again."
): string {
	const candidates: string[] = []

	if (error instanceof Error && error.message.trim()) {
		candidates.push(error.message.trim())
	}

	if (error && typeof error === "object") {
		const o = error as Record<string, unknown>
		const top = readNestedMessage(o)
		if (top) candidates.push(top)

		const data = o.data as Record<string, unknown> | undefined
		if (data) {
			const fromData = readNestedMessage(data)
			if (fromData) candidates.push(fromData)
			const body = data.body
			const fromBody = readNestedMessage(body)
			if (fromBody) candidates.push(fromBody)
			if (body && typeof body === "object") {
				const nest = readNestedMessage((body as Record<string, unknown>).error)
				if (nest) candidates.push(nest)
			}
		}

		const body = o.body as Record<string, unknown> | undefined
		if (body) {
			const fromBody = readNestedMessage(body)
			if (fromBody) candidates.push(fromBody)
			const nest = readNestedMessage(body.error)
			if (nest) candidates.push(nest)
		}
	}

	const specific = candidates.find(m => !isGenericMessage(m))
	if (specific) return specific
	if (candidates[0]) return candidates[0]
	return fallback
}
