/**
 * Fail fast when CI (or an explicit E2E_AUTH_API_URL) expects a live Better Auth API
 * but the endpoint is unreachable — avoids silently omitting authenticated projects.
 */
export async function assertAuthApiReady(authApiUrl: string): Promise<void> {
	const base = authApiUrl.endsWith("/") ? authApiUrl : `${authApiUrl}/`
	const probeUrl = new URL("ok", base).toString()

	let lastError: unknown
	for (let attempt = 1; attempt <= 30; attempt++) {
		try {
			const res = await fetch(probeUrl, {
				method: "GET",
				signal: AbortSignal.timeout(3000),
			})
			if (res.ok) return
			lastError = new Error(`HTTP ${res.status}`)
		} catch (error) {
			lastError = error
		}
		await new Promise(resolve => setTimeout(resolve, 1000))
	}

	throw new Error(
		`[e2e] Auth API unavailable at ${authApiUrl} (probed ${probeUrl}). ` +
			`CI authenticated Playwright tests require a running backend. Last error: ${String(lastError)}`
	)
}
