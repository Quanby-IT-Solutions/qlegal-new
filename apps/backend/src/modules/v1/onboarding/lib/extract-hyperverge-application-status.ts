const WRAPPER_STATUSES = new Set(["success", "failure", "ok"])

function pickString(value: unknown): string | null {
	if (typeof value !== "string") return null
	const trimmed = value.trim()
	return trimmed.length > 0 ? trimmed : null
}

function asRecord(value: unknown): Record<string, unknown> | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null
	return value as Record<string, unknown>
}

function isWrapperStatus(value: string): boolean {
	return WRAPPER_STATUSES.has(value.toLowerCase().trim().replace(/\s+/g, "_"))
}

/**
 * Prefer HyperVerge `applicationStatus` over HTTP/API wrapper `status` (`success`/`failure`).
 */
export function extractHypervergeApplicationStatus(json: unknown): string | null {
	const root = asRecord(json)
	if (!root) return null
	const result = asRecord(root.result)

	const sdkCallback = asRecord(root.sdkCallback)
	const application =
		pickString(root.applicationStatus) ??
		pickString(result?.applicationStatus ?? null) ??
		pickString(sdkCallback?.status ?? null)
	if (application && !isWrapperStatus(application)) return application

	for (const candidate of [root.status, result?.status]) {
		const value = pickString(candidate)
		if (!value || isWrapperStatus(value)) continue
		return value
	}

	return null
}
