import type { AuthSession } from "@repo/auth"

export type SessionFetchOutcome =
	| { kind: "authenticated"; session: AuthSession }
	| { kind: "unauthenticated" }
	| { kind: "unreachable" }

export function isRetryableSessionStatus(status: number): boolean {
	return status === 425 || status === 429 || status >= 500
}

export function parseSessionPayload(data: unknown): AuthSession | null {
	if (!data || typeof data !== "object") return null
	const record = data as Record<string, unknown>
	if (record.session === null) return null
	if (record.user && typeof record.user === "object") {
		return data as AuthSession
	}
	return null
}

/**
 * Classify a single /get-session HTTP response.
 * Returns `"retry"` for transient outages; never confuses auth failure with restart.
 */
export function classifySessionHttpResponse(
	status: number,
	data: unknown
): SessionFetchOutcome | "retry" {
	if (status === 401 || status === 403) {
		return { kind: "unauthenticated" }
	}

	if (!Number.isFinite(status) || status < 200) {
		return "retry"
	}

	if (!isOkStatus(status)) {
		return isRetryableSessionStatus(status) ? "retry" : { kind: "unauthenticated" }
	}

	const session = parseSessionPayload(data)
	if (session) {
		return { kind: "authenticated", session }
	}
	return { kind: "unauthenticated" }
}

function isOkStatus(status: number): boolean {
	return status >= 200 && status < 300
}

/** After exhausting retries that all returned `"retry"`. */
export function unreachableSessionOutcome(): SessionFetchOutcome {
	return { kind: "unreachable" }
}
