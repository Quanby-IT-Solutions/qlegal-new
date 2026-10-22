/**
 * Only retry `/generate/token` with a JSON body when multipart looks like a format rejection.
 * Never retry on 5xx / 504 — that doubles Cloudflare gateway waits and looks like a remint loop.
 */
export function shouldRetryDoconchainGenerateTokenWithJson(status: number): boolean {
	return status === 400 || status === 415 || status === 422
}

export function isDoconchainTokenUpstreamOutage(status: number, raw: string): boolean {
	if (status >= 500) return true
	return /gateway time-?out|cloudflare|502 bad gateway|503 service/i.test(raw)
}
