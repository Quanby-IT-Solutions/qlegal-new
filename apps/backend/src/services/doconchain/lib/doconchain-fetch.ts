import { env } from "@/config/env.config"

/**
 * `fetch` with a ceiling, for every DocOnChain call.
 *
 * **DocOnChain staging stalls rather than refusing** — see `DOCONCHAIN_TIMEOUT_MS`. An
 * unbounded call held the request open until the caller gave up, and the caller's copy for
 * that is "the connection is slow at the moment": the one explanation that cannot be true,
 * since the connection was fine and the vendor was not answering.
 *
 * The rethrow matters as much as the timeout. `AbortSignal.timeout` raises `TimeoutError`,
 * which says nothing about who timed out; callers wrap failures as
 * `Could not open signing: <message>`, so the message has to name DocOnChain itself to be
 * worth anything by the time a person reads it.
 */
export async function dcFetch(url: string, init: RequestInit = {}): Promise<Response> {
	try {
		// The one place that calls global `fetch` directly — everything else goes through here.
		return await fetch(url, {
			...init,
			signal: init.signal ?? AbortSignal.timeout(env.DOCONCHAIN_TIMEOUT_MS),
		})
	} catch (e) {
		const isTimeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")
		if (!isTimeout) throw e
		const { pathname } = new URL(url)
		throw new Error(
			`DocOnChain did not respond within ${env.DOCONCHAIN_TIMEOUT_MS}ms (${pathname}). ` +
				`The vendor is unreachable or stalled, not the caller.`
		)
	}
}
