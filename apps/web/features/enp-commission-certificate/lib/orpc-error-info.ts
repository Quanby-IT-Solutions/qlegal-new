/**
 * Reads the structured part of an oRPC error (`code` and `data`), whichever client shape it
 * arrived in. Messages still go through `getOrpcMutationErrorMessage`; this is for branching.
 */
export type OrpcErrorInfo = { code?: string; data?: Record<string, unknown> }

function asRecord(value: unknown): Record<string, unknown> | undefined {
	return value && typeof value === "object" ? (value as Record<string, unknown>) : undefined
}

export function readOrpcErrorInfo(error: unknown): OrpcErrorInfo {
	const top = asRecord(error)
	if (!top) return {}
	const candidates = [top, asRecord(asRecord(top.data)?.body), asRecord(top.body)]
	for (const candidate of candidates) {
		if (candidate && typeof candidate.code === "string") {
			return { code: candidate.code, data: asRecord(candidate.data) }
		}
	}
	return {}
}
