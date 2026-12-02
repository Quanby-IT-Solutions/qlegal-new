import { ORPCError } from "@orpc/server"

import { QsignStepUpErrorDataSchema } from "@repo/contracts"

/**
 * Email-MFA step-up for qsign completion.
 *
 * `EmailMfaService.getStatus` / `verifyOtp` decide whether this session still
 * owes a code. The thrown error carries `data.stepUp` and
 * `data.code = STEP_UP_REQUIRED`, which `isStepUp` detects. The message also
 * contains "step-up" so a host callback written against that phrase matches.
 */
export function stepUpRequiredError(message = "step-up required"): ORPCError<string, unknown> {
	const data = QsignStepUpErrorDataSchema.parse({ code: "STEP_UP_REQUIRED", stepUp: true })
	return new ORPCError("FORBIDDEN", { message, data })
}

export function isStepUp(error: unknown): boolean {
	if (!error || typeof error !== "object") return false
	const data = (error as { data?: { code?: unknown; stepUp?: unknown } }).data
	if (data?.stepUp === true || data?.code === "STEP_UP_REQUIRED") return true
	const message = "message" in error ? (error as { message?: unknown }).message : undefined
	return typeof message === "string" && /step-up/i.test(message)
}

export function asStepUpError(error: unknown): ORPCError<string, unknown> {
	if (isStepUp(error) && error instanceof ORPCError) return error
	const message = error instanceof Error && error.message ? error.message : "step-up required"
	const withPhrase = /step-up/i.test(message) ? message : `step-up required: ${message}`
	return stepUpRequiredError(withPhrase)
}
