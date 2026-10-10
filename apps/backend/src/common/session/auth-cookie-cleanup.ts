import type { Response } from "express"

const AUTH_COOKIE_BASE_NAMES = [
	"better-auth.session_token",
	"better-auth.session-token",
	"better-auth.session_data",
	"better-auth.account_data",
	"better-auth.dont_remember",
] as const

const AUTH_COOKIE_PATHS = ["/", "/api", "/api/v1", "/api/v1/auth"] as const
const AUTH_COOKIE_CHUNK_INDEXES = [0, 1, 2, 3, 4] as const
const LEGACY_AUTH_COOKIE_PARENT_DOMAINS = [".quanbyit.com", ".quanbyai.com"] as const

function cookieNamesForSessionClear(): string[] {
	const names = new Set<string>()
	for (const baseName of AUTH_COOKIE_BASE_NAMES) {
		for (const name of [baseName, `__Secure-${baseName}`]) {
			names.add(name)
			if (name.includes("session-token")) {
				for (const index of AUTH_COOKIE_CHUNK_INDEXES) {
					names.add(`${name}.${index}`)
				}
			}
		}
	}
	return [...names]
}

function cookieDomainsForSessionClear(): Array<string | undefined> {
	const domains = new Set<string | undefined>([undefined])
	const configured = process.env.BETTER_AUTH_COOKIE_DOMAIN?.trim()
	if (configured) domains.add(configured)
	for (const legacyDomain of LEGACY_AUTH_COOKIE_PARENT_DOMAINS) {
		domains.add(legacyDomain)
	}
	return [...domains]
}

export function clearAuthSessionCookies(res: Response | undefined): void {
	if (!res) return
	res.setHeader("x-qlegal-auth-recovery", "platform-session-mismatch")
	for (const name of cookieNamesForSessionClear()) {
		for (const path of AUTH_COOKIE_PATHS) {
			for (const domain of cookieDomainsForSessionClear()) {
				const options = {
					httpOnly: true,
					path,
					sameSite: "lax" as const,
					secure: process.env.NODE_ENV === "production",
					...(domain ? { domain } : {}),
				}
				res.clearCookie(name, {
					...options,
				})
			}
		}
	}
}
