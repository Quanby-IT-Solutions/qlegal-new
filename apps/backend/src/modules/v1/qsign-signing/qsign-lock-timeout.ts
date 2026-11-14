import { ORPCError } from "@orpc/server"

/** Stable code for a ceremony that gave up waiting for another document's lock. */
export const SIGNING_BUSY = "SIGNING_BUSY"
export const SIGNING_BUSY_MESSAGE =
	"Someone else is finishing a step on this document. Try again in a moment."

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null
}

/** True for the Postgres "lock not available" a `lock_timeout` raises, however the driver wrapped it. */
export function isLockTimeout(error: unknown): boolean {
	let current: unknown = error
	for (let depth = 0; depth < 4 && isRecord(current); depth++) {
		if (current.code === "55P03") return true
		current = current.cause
	}
	return false
}

export function signingBusy(): ORPCError<"CONFLICT", { code: string }> {
	return new ORPCError("CONFLICT", { message: SIGNING_BUSY_MESSAGE, data: { code: SIGNING_BUSY } })
}
