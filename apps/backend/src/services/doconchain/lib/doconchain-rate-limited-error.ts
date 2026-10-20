/**
 * DocOnChain throttled the request (429 / `E_TOO_MANY_REQUESTS`). Production allows 10 requests
 * per window, so callers must surface "try again shortly" — never treat it as "not found",
 * "unauthorized", or "member of a foreign organization".
 */
export class DoconchainRateLimitedError extends Error {
	constructor(readonly retryAfterSec: number | null = null) {
		super(
			`The signing service is busy right now. Please wait ${
				retryAfterSec ? `about ${retryAfterSec} seconds` : "a minute"
			} and try again.`
		)
		this.name = "DoconchainRateLimitedError"
	}
}

/** DocOnChain throttles with 429, but its handler can also wrap the throttle in other statuses. */
export function isDoconchainThrottleResponse(status: number, body: string): boolean {
	return status === 429 || /E_TOO_MANY_REQUESTS|too many requests/i.test(body)
}

export function parseRetryAfterSec(header: string | null): number | null {
	const seconds = Number(header)
	return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null
}
