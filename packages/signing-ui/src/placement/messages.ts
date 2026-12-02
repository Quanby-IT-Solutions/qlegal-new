const OFFLINE_WRITE_NOT_SAVED = "You're offline — this change was not saved"

/**
 * The same wording the web app shows for a failed field save.
 *
 * Duck-typed so the package does not import the app's `ApiError`. A 4xx
 * repeats the server's message. 401, 403 and 429 use the house sentences.
 * Anything else, including a transport error, stays on the fallback.
 */
export function saveFailureMessage(error: unknown, fallback: string): string {
	if (error instanceof Error && error.message === OFFLINE_WRITE_NOT_SAVED) {
		return OFFLINE_WRITE_NOT_SAVED
	}
	if (typeof error === "object" && error !== null && "status" in error) {
		const status = Number((error as { status: unknown }).status)
		const message = "message" in error ? String((error as { message: unknown }).message) : ""
		if (status === 401 || status === 403) return "You are not allowed to do that"
		if (status === 429) return "Too many requests — try again shortly"
		if (status >= 400 && status < 500 && message) return message
	}
	return fallback
}
