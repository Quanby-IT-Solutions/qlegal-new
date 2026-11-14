import {
	UPLOAD_LOCATION_VERIFICATION_REQUIRED_CODE,
	UPLOAD_LOCATION_VERIFICATION_REQUIRED_MESSAGE,
} from "@repo/contracts"

const MAX_DEPTH = 6

function scan(value: unknown, depth: number): boolean {
	if (!value || typeof value !== "object" || depth > MAX_DEPTH) return false
	const record = value as Record<string, unknown>
	if (record.code === UPLOAD_LOCATION_VERIFICATION_REQUIRED_CODE) return true
	if (
		record.message === UPLOAD_LOCATION_VERIFICATION_REQUIRED_MESSAGE &&
		(record.code === "FORBIDDEN" || record.status === 403)
	) {
		return true
	}
	for (const key of ["data", "body", "error", "cause"]) {
		if (scan(record[key], depth + 1)) return true
	}
	return false
}

/**
 * True when a mutation failed because the server wants a fresh upload location check. The
 * error shape varies by client (oRPC error, OpenAPI fetch error, Nest `{ error }` body), so the
 * code is looked up in the usual nesting places rather than at one fixed path.
 */
export function isUploadLocationVerificationRequiredError(error: unknown): boolean {
	return scan(error, 0)
}
