/**
 * Detect auth failures from oRPC / fetch / Better Auth client errors so queries
 * do not retry and flood the API with 401s.
 */
export function isUnauthorizedQueryError(error: unknown): boolean {
	if (!error || typeof error !== "object") return false

	const record = error as Record<string, unknown>

	if (isUnauthorizedStatus(record.status) || isUnauthorizedStatus(record.statusCode)) {
		return true
	}

	if (record.code === "UNAUTHORIZED" || record.code === "FORBIDDEN") {
		return true
	}

	const response = record.response
	if (response && typeof response === "object") {
		const status = (response as Record<string, unknown>).status
		if (isUnauthorizedStatus(status)) return true
	}

	const data = record.data
	if (data && typeof data === "object") {
		const nested = data as Record<string, unknown>
		if (isUnauthorizedStatus(nested.status) || isUnauthorizedStatus(nested.statusCode)) {
			return true
		}
		if (nested.code === "UNAUTHORIZED" || nested.code === "FORBIDDEN") return true
	}

	if (typeof record.message === "string") {
		const message = record.message.toLowerCase()
		if (
			message.includes("unauthorized") ||
			message.includes("forbidden") ||
			/\b401\b/.test(message) ||
			/\b403\b/.test(message)
		) {
			return true
		}
	}

	return false
}

function isUnauthorizedStatus(value: unknown): boolean {
	return value === 401 || value === 403
}
