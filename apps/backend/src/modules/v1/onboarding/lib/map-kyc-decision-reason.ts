import { isKycClientReasonCode, type KycClientReasonCode } from "@repo/contracts"

/**
 * Map HyperVerge flags and a dedupe signal to exactly one client-safe code.
 *
 * Priority: duplicate_account, id_expired, id_unreadable, face_mismatch, liveness_failed, other.
 * The returned code is the only text that may reach a customer. Callers keep raw flags internal.
 */
export function mapKycDecisionReason(input: {
	flags?: readonly string[] | null
	failureReason?: string | null
	/** Dedupe review is still pending, or a matched UID was recorded (face dedupe). */
	faceDedupe?: boolean
	explicitCode?: string | null
}): KycClientReasonCode {
	if (input.explicitCode && isKycClientReasonCode(input.explicitCode)) return input.explicitCode
	if (input.faceDedupe) return "duplicate_account"

	const haystack = [input.failureReason ?? "", ...(input.flags ?? [])].join("\n").toLowerCase()
	if (!haystack.trim()) return "other"
	if (matchesIdExpired(haystack)) return "id_expired"
	if (matchesIdUnreadable(haystack)) return "id_unreadable"
	if (matchesFaceMismatch(haystack)) return "face_mismatch"
	if (matchesLivenessFailed(haystack)) return "liveness_failed"
	return "other"
}

function matchesIdExpired(haystack: string): boolean {
	return /expir/.test(haystack)
}

function matchesIdUnreadable(haystack: string): boolean {
	return (
		/document\s+not\s+detect/.test(haystack) ||
		/blur/.test(haystack) ||
		/glare/.test(haystack) ||
		/cropp/.test(haystack) ||
		/ocr/.test(haystack) ||
		/face\s+not\s+clear/.test(haystack) ||
		/captured\s+from\s+screen/.test(haystack)
	)
}

function matchesFaceMismatch(haystack: string): boolean {
	return /face\s+match\s+fail/.test(haystack) || /selfie\s*-\s*id\s+match/.test(haystack)
}

function matchesLivenessFailed(haystack: string): boolean {
	return (
		/liveness/.test(haystack) ||
		/no\s+live\s+face/.test(haystack) ||
		/spoof/.test(haystack) ||
		/printed\s+photo/.test(haystack)
	)
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value)

/** Pull flag and failure strings out of a webhook body or Logs payload. Internal use only. */
export function collectKycFailureSignals(...sources: unknown[]): string[] {
	const signals: string[] = []
	const seen = new Set<string>()
	const push = (value: string) => {
		const trimmed = value.trim()
		if (!trimmed || seen.has(trimmed)) return
		seen.add(trimmed)
		signals.push(trimmed)
	}

	const visit = (value: unknown, depth: number) => {
		if (depth > 6 || !isRecord(value)) return
		if (Array.isArray(value.flagsFound)) {
			for (const flag of workflowFlagsFromFlagsFound(value.flagsFound)) push(flag)
			for (const flag of value.flagsFound) {
				if (typeof flag === "string") push(flag)
			}
		}
		if (Array.isArray(value.workflowFlags)) {
			for (const flag of value.workflowFlags) {
				if (typeof flag === "string") push(flag)
			}
		}
		for (const key of ["failureReason", "failure_reason", "error"]) {
			if (typeof value[key] === "string") push(value[key])
		}
		for (const key of ["result", "details", "summary"]) {
			if (isRecord(value[key]) || Array.isArray(value[key])) {
				if (Array.isArray(value[key])) {
					for (const entry of value[key] as unknown[]) visit(entry, depth + 1)
				} else {
					visit(value[key], depth + 1)
				}
			}
		}
	}

	for (const source of sources) visit(source, 0)
	return signals
}

/** Same shape as HyperVerge `flagsFound`: `{ module, flags: { key: message } }`. */
function workflowFlagsFromFlagsFound(flagsFound: unknown[]): string[] {
	const flags: string[] = []
	for (const entry of flagsFound) {
		if (!isRecord(entry)) continue
		const moduleId = typeof entry.module === "string" ? entry.module : "Workflow"
		const flagMap = entry.flags
		if (!isRecord(flagMap)) continue
		for (const message of Object.values(flagMap)) {
			if (typeof message !== "string" || !message.trim()) continue
			flags.push(`${moduleId}: ${message.trim()}`)
		}
	}
	return flags
}
