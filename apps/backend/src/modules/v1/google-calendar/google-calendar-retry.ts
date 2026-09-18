type GoogleCalendarErrorShape = {
	code?: number
	response?: { status?: number }
}

export type GoogleCalendarErrorClass = "retry" | "reauthorize" | "permanent"

function statusOf(error: unknown): number | undefined {
	if (!error || typeof error !== "object") return undefined
	const candidate = error as GoogleCalendarErrorShape
	return candidate.code ?? candidate.response?.status
}

export function classifyGoogleCalendarError(error: unknown): GoogleCalendarErrorClass {
	const status = statusOf(error)
	if (status === 401) return "reauthorize"
	if (status === 429 || (status !== undefined && status >= 500)) return "retry"
	return "permanent"
}

export function retryDelayMs(attempt: number): number {
	return Math.min(60_000, 1_000 * 2 ** Math.max(0, attempt - 1))
}
