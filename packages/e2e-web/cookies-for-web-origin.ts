import type { Cookie } from "@playwright/test"

/**
 * Auth sign-in hits the Nest API (often `127.0.0.1:3080` in CI) while Playwright
 * browses the Next app (`localhost:3001`). Those hosts do not share cookies, so
 * remap Set-Cookie domains onto the web origin before `addCookies`.
 */
export function cookiesForWebOrigin(cookies: Cookie[], webOrigin: string): Cookie[] {
	const { hostname, protocol } = new URL(webOrigin)
	const secureOrigin = protocol === "https:"

	return cookies.map(cookie => {
		const sameSite =
			cookie.sameSite === "None" && !secureOrigin
				? ("Lax" as const)
				: (cookie.sameSite ?? "Lax")

		return {
			name: cookie.name,
			value: cookie.value,
			domain: hostname,
			path: cookie.path || "/",
			expires: cookie.expires,
			httpOnly: cookie.httpOnly,
			secure: secureOrigin ? cookie.secure : false,
			sameSite,
		}
	})
}
