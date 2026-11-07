/**
 * Convert a Better Auth client error into a thrown Error that keeps its HTTP
 * status. The global query-client Sentry handler skips reporting 4xx responses,
 * but only when the thrown error carries a `status` — a bare `new Error(message)`
 * sends expected failures (wrong password, duplicate email) to Sentry as noise.
 */
export function betterAuthError(
	error: { message?: string | null; status?: number | null } | null | undefined,
	fallbackMessage: string
): Error {
	return Object.assign(new Error(error?.message || fallbackMessage), {
		status: typeof error?.status === "number" ? error.status : undefined,
	})
}
