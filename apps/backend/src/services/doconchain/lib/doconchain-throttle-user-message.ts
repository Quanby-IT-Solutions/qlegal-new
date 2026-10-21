/**
 * DocOnChain shares one small request window (production: ~10 requests/window) between our
 * server and the open editor tab. When that window is full, DocOnChain replies 401/429 and the
 * adapter enters a short cooldown whose failure strings carry the remaining seconds
 * (e.g. `… 401 DocOnChain refused /generate/token; retry in ~45s`, `429 … retry in ~12s`,
 * `DocOnChain is busy right now. Please wait about 30 seconds …`).
 *
 * This maps such a raw error into a single generic, user-facing sentence that tells the ENP how
 * long until it is available again — instead of leaking the raw vendor/HTTP text to the UI.
 *
 * Returns `null` when the error is NOT a temporary throttle/cooldown (e.g. a genuine
 * `401 E_UNAUTHORIZED_ACCESS` provisioning problem, a corrupt PDF, or a payload rejection), so
 * the caller keeps its own specific message.
 */
const THROTTLE_MARKERS =
	/\b429\b|E_TOO_MANY_REQUESTS|too many requests|rate limit|busy right now|retry in ~?\d+\s*s|timed out or returned 5xx|\bcooldown\b|refused \/generate\/token/i

const REMAINING_SECONDS_PATTERNS = [
	/retry in ~?(\d+)\s*s\b/i,
	/retry-?after ~?(\d+)/i,
	/wait (?:about )?(\d+)\s*s(?:econds?)?/i,
	/about (\d+) seconds?/i,
]

export function toDoconchainThrottleUserMessage(rawError: string): string | null {
	if (!rawError || !THROTTLE_MARKERS.test(rawError)) return null

	let remainingSec: number | null = null
	for (const pattern of REMAINING_SECONDS_PATTERNS) {
		const match = rawError.match(pattern)
		if (!match) continue
		const value = Number(match[1])
		if (Number.isFinite(value) && value > 0) {
			remainingSec = Math.ceil(value)
			break
		}
	}

	const when = remainingSec
		? `in about ${remainingSec} second${remainingSec === 1 ? "" : "s"}`
		: "in about a minute"

	return `The signing service is temporarily busy and briefly unavailable. Please try again ${when}.`
}
