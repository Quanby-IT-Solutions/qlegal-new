import { ADMIN_CERTIFICATE_UPLOAD_CHANGED } from "@repo/contracts"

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

/**
 * A stale approve or reject: `CONFLICT` with `data.code` `commission_certificate_changed`, the
 * code a stale upload carries (T-007 re-review). The page refreshes and shows the changed message.
 */
export function isCertificateChangedError(error: unknown): boolean {
	const { code, data } = readOrpcErrorInfo(error)
	return code === "CONFLICT" && data?.code === ADMIN_CERTIFICATE_UPLOAD_CHANGED
}
