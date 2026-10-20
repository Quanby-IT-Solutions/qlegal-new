/**
 * Only retry `/generate/token` with a JSON body when multipart looks like a format rejection.
 * Never retry on 5xx / 504 — that doubles Cloudflare gateway waits and looks like a remint loop.
 */
export function shouldRetryDoconchainGenerateTokenWithJson(status: number, raw?: string): boolean {
	if (status !== 400 && status !== 415 && status !== 422) return false
	// These are credential rejections, not a multipart parse failure. A second POST
	// doubles traffic into DocOnChain's 10-request window.
	if (raw && /api client not found|unauthorized|E_UNAUTHORIZED/i.test(raw)) return false
	return true
}

export function isDoconchainTokenUpstreamOutage(status: number, raw: string): boolean {
	if (status >= 500) return true
	return /gateway time-?out|cloudflare|502 bad gateway|503 service/i.test(raw)
}
