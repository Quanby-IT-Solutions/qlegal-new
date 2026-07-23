import { request, type Cookie } from "@playwright/test"

/**
 * Nest oRPC base for profile routes (…/api/v1/), derived from the Better Auth base (…/api/v1/auth/).
 */
export function v1ApiBaseFromAuthUrl(authApiUrl: string): string {
	return authApiUrl.replace(/\/?auth\/?$/, "/")
}

function cookieHeader(cookies: Cookie[]): string {
	return cookies.map(cookie => `${cookie.name}=${cookie.value}`).join("; ")
}

/**
 * Ensure the e2e user can use client site routes: client profile row + T&C accepted.
 * Email/password sign-up alone does not always create these in CI.
 */
export async function ensureE2eClientReady(options: {
	authApiUrl: string
	webOrigin: string
	cookies: Cookie[]
}): Promise<void> {
	const api = await request.newContext({
		baseURL: v1ApiBaseFromAuthUrl(options.authApiUrl),
		extraHTTPHeaders: {
			"Content-Type": "application/json",
			"Origin": options.webOrigin,
			"Cookie": cookieHeader(options.cookies),
		},
	})

	try {
		const ensureRes = await api.post("profile/me/ensure-client", { data: {} })
		if (!ensureRes.ok()) {
			const body = await ensureRes.text()
			throw new Error(
				`[e2e setup] ensure-client failed: ${ensureRes.status()} – ${body.slice(0, 500)}`
			)
		}

		const termsRes = await api.post("profile/me/accept-terms", { data: {} })
		if (!termsRes.ok()) {
			const body = await termsRes.text()
			throw new Error(
				`[e2e setup] accept-terms failed: ${termsRes.status()} – ${body.slice(0, 500)}`
			)
		}
	} finally {
		await api.dispose()
	}
}
