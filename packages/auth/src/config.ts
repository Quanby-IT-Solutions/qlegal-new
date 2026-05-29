import type { IncomingMessage } from "node:http"

import { createEnv } from "@t3-oss/env-core"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { createAuthMiddleware } from "better-auth/api"
import { openAPI } from "better-auth/plugins"
import { z } from "zod"

import { createDBClient } from "@repo/db/client"
import { accounts, sessions, users, verifications } from "@repo/db/schema"

/**
 * Type-safe environment variable validation for Auth package
 *
 * Validates auth-related environment variables at module load time.
 * This ensures all required auth configuration is present before initialization.
 */
export const authEnv = createEnv({
	server: {
		// Authentication
		BETTER_AUTH_SECRET: z.string(),
		BETTER_AUTH_TRUSTED_ORIGINS: z.string(),
		BETTER_AUTH_COOKIE_DOMAIN: z.string().optional(),
		/**
		 * Public origin used for OAuth redirect_uri and auth URLs (must match the tab
		 * origin). In dev, default `http://localhost:3001` (Next.js; `/api` proxies to Nest).
		 * If this points at a different host/port than the browser, Google’s callback
		 * will not receive OAuth state cookies → `please_restart_the_process`.
		 */
		BETTER_AUTH_URL: z.string().url().optional(),

		// OAuth Providers (Google)
		GOOGLE_CLIENT_ID: z.string().optional(),
		GOOGLE_CLIENT_SECRET: z.string().optional(),
	},
	runtimeEnv: process.env,
	skipValidation: !!process.env.CI || process.env.npm_lifecycle_event === "lint",
})

/**
 * Public basePath used by Better Auth.
 *
 * This MUST match the URL prefix that Better Auth is mounted on as seen by
 * the browser, because Better Auth uses it to construct OAuth redirect URIs
 * (e.g. `${baseURL}${basePath}/callback/google`). If this is `/auth` while
 * the route is actually exposed at `/api/v1/auth`, Google sends the user
 * back to a 404.
 *
 * The backend's auth middleware normalizes any future versioned requests
 * (e.g. `/api/v2/auth/*`) to this canonical path before passing them to
 * Better Auth, so all versions share a single Better Auth instance.
 */
export const AUTH_BASE_PATH = "/api/v1/auth"

const DEV_DEFAULT_PUBLIC_ORIGIN = "http://localhost:3001"

function oauthStateCleanupPlugin() {
	return {
		id: "oauth-state-cleanup",
		hooks: {
			after: [
				{
					matcher(context: { path?: string }) {
						return context.path === "/sign-out"
					},
					handler: createAuthMiddleware(async ctx => {
						for (const cookieKey of ["state", "oauth_state"] as const) {
							const authCookie = ctx.context.createAuthCookie(cookieKey)
							ctx.setCookie(authCookie.name, "", {
								...authCookie.attributes,
								maxAge: 0,
							})
						}
					}),
				},
			],
		},
	}
}

function resolveBetterAuthBaseURL(): string | undefined {
	if (authEnv.BETTER_AUTH_URL) return authEnv.BETTER_AUTH_URL.replace(/\/$/, "")
	// Nest often runs without NODE_ENV in .env; treat unset as non-production so OAuth
	// redirect_uri targets Next (:3001), not the proxied Nest listener (:3000).
	const nodeEnv = process.env.NODE_ENV ?? "development"
	if (nodeEnv !== "production") return DEV_DEFAULT_PUBLIC_ORIGIN
	return undefined
}

function firstRequestHeader(req: IncomingMessage, name: string): string | undefined {
	const value = req.headers[name]
	if (!value) return undefined
	return (Array.isArray(value) ? value[0] : value).split(",")[0]?.trim()
}

function isNestInternalHost(host: string): boolean {
	return host.startsWith("127.0.0.1:") || host === "localhost:3080" || host === "127.0.0.1:3080"
}

/**
 * Browser-facing origin from a proxied request (Next → Nest).
 * Used in dev so OAuth redirect_uri matches the tab (localhost vs nip.io).
 */
export function parsePublicOriginFromRequest(req: IncomingMessage): string | undefined {
	const forwardedHost = firstRequestHeader(req, "x-forwarded-host")
	const forwardedProto = firstRequestHeader(req, "x-forwarded-proto") ?? "http"
	if (forwardedHost) {
		return `${forwardedProto}://${forwardedHost}`.replace(/\/$/, "")
	}

	const origin = firstRequestHeader(req, "origin")
	if (origin) return origin.replace(/\/$/, "")

	const referer = firstRequestHeader(req, "referer")
	if (referer) {
		try {
			return new URL(referer).origin
		} catch {
			/* ignore */
		}
	}

	const host = firstRequestHeader(req, "host")
	if (host && !isNestInternalHost(host)) {
		return `http://${host}`.replace(/\/$/, "")
	}

	return undefined
}

function isPrivateIpv4(hostname: string): boolean {
	const parts = hostname.split(".").map(part => Number(part))
	if (parts.length !== 4 || parts.some(part => Number.isNaN(part) || part < 0 || part > 255)) {
		return false
	}
	if (parts[0] === 10) return true
	if (parts[0] === 127) return true
	if (parts[0] === 192 && parts[1] === 168) return true
	if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true
	return false
}

/** Dev-only: allow LAN tabs on :3001 (raw IP, nip.io, localhost) for CSRF checks. */
export function isDevPrivateLanWebOrigin(origin: string): boolean {
	if ((process.env.NODE_ENV ?? "development") === "production") return false
	try {
		const url = new URL(origin)
		if (url.protocol !== "http:") return false
		const port = url.port || "80"
		if (port !== "3001") return false

		const host = url.hostname
		if (host === "localhost" || host === "127.0.0.1") return true
		if (/^\d+\.\d+\.\d+\.\d+\.nip\.io$/.test(host)) return true
		return isPrivateIpv4(host)
	} catch {
		return false
	}
}

/** nip.io ↔ bare IP pairs so host and QLearn dev can use either URL in dev. */
function deriveLanOriginAliases(origins: string[]): string[] {
	const aliases: string[] = []
	for (const origin of origins) {
		try {
			const url = new URL(origin)
			const port = url.port || "3001"
			const nipMatch = url.hostname.match(/^(\d+\.\d+\.\d+\.\d+)\.nip\.io$/)
			if (nipMatch) {
				aliases.push(`${url.protocol}//${nipMatch[1]}:${port}`)
			}
			if (isPrivateIpv4(url.hostname)) {
				aliases.push(`${url.protocol}//${url.hostname}.nip.io:${port}`)
			}
		} catch {
			/* ignore */
		}
	}
	return aliases
}

/** All trusted origins from env (+ configured BETTER_AUTH_URL + LAN aliases). */
export function resolveAllTrustedOrigins(): string[] {
	const fromEnv =
		authEnv.BETTER_AUTH_TRUSTED_ORIGINS?.split(",")
			.map(origin => origin.trim())
			.filter(Boolean) ?? []
	const configured = resolveBetterAuthBaseURL()
	const merged = configured ? [...fromEnv, configured] : fromEnv
	const withAliases = [...merged, ...deriveLanOriginAliases(merged)]
	return [...new Set(withAliases)]
}

function originFromFetchRequest(request?: Request): string | undefined {
	if (!request) return undefined
	const origin = request.headers.get("origin")
	if (origin) return origin.replace(/\/$/, "")

	const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim()
	const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? "http"
	if (forwardedHost) {
		return `${proto}://${forwardedHost}`.replace(/\/$/, "")
	}

	return undefined
}

async function resolveTrustedOriginsForFetchRequest(
	request?: Request
): Promise<string[]> {
	const base = resolveAllTrustedOrigins()
	const dynamic = originFromFetchRequest(request)
	if (dynamic && isDevPrivateLanWebOrigin(dynamic)) {
		return [...new Set([...base, dynamic])]
	}
	return base
}

/** Restore Origin on Nest when Next proxy omits it (avoids Better Auth 403). */
export function ensureBrowserOriginOnProxiedRequest(req: IncomingMessage): void {
	const existing = firstRequestHeader(req, "origin")
	if (existing) {
		req.headers.origin = canonicalizeDevPublicOrigin(existing)
		return
	}

	const forwardedHost = firstRequestHeader(req, "x-forwarded-host")
	const proto = firstRequestHeader(req, "x-forwarded-proto") ?? "http"
	if (forwardedHost) {
		req.headers.origin = canonicalizeDevPublicOrigin(`${proto}://${forwardedHost}`)
	}
}

function isOriginTrustedForDev(origin: string): boolean {
	return resolveAllTrustedOrigins().includes(origin) || isDevPrivateLanWebOrigin(origin)
}

/**
 * Google OAuth rejects redirect_uri on bare private IPs (10.x, 192.168.x).
 * Map to nip.io so redirect_uri is a hostname while still resolving to the same machine.
 */
export function canonicalizeDevPublicOrigin(origin: string): string {
	const nodeEnv = process.env.NODE_ENV ?? "development"
	if (nodeEnv === "production") return origin.replace(/\/$/, "")

	try {
		const url = new URL(origin)
		if (isPrivateIpv4(url.hostname) && !url.hostname.endsWith(".nip.io")) {
			const port = url.port || "3001"
			return `${url.protocol}//${url.hostname}.nip.io:${port}`.replace(/\/$/, "")
		}
		return origin.replace(/\/$/, "")
	} catch {
		return origin.replace(/\/$/, "")
	}
}

/** Dev: pick origin from request when it is trusted; prod: env only. */
export function resolveBetterAuthBaseURLForRequest(req: IncomingMessage): string | undefined {
	const configured = resolveBetterAuthBaseURL()
	const nodeEnv = process.env.NODE_ENV ?? "development"
	if (nodeEnv === "production") return configured

	const fromRequest = parsePublicOriginFromRequest(req)
	if (fromRequest && isOriginTrustedForDev(fromRequest)) {
		return canonicalizeDevPublicOrigin(fromRequest)
	}

	return configured
}

/**
 * Creates a Better Auth instance configured with Drizzle adapter.
 *
 * The auth instance uses database connection from @repo/db and is
 * configured to work across multiple apps (backend, web, mobile via API).
 *
 * Uses a neutral basePath ("/auth") - the backend normalizes versioned
 * paths (/api/v1/auth/*, /api/v2/auth/*) to this basePath before handling.
 *
 * @returns Better Auth instance
 */
export function createAuth(baseURLOverride?: string): ReturnType<typeof betterAuth> {
	const db = createDBClient()

	const googleClientId = authEnv.GOOGLE_CLIENT_ID
	const googleClientSecret = authEnv.GOOGLE_CLIENT_SECRET
	const googleOAuthEnabled = Boolean(googleClientId && googleClientSecret)

	const baseURL = (baseURLOverride ?? resolveBetterAuthBaseURL())?.replace(/\/$/, "")
	const useSecureCookies = baseURL?.startsWith("https://") ?? false

	return betterAuth({
		database: drizzleAdapter(db, {
			provider: "pg",
			schema: {
				users,
				sessions,
				accounts,
				verifications,
			},
			usePlural: true,
		}),
		...(baseURL ? { baseURL } : {}),
		basePath: AUTH_BASE_PATH,
		secret: authEnv.BETTER_AUTH_SECRET,
		emailAndPassword: {
			enabled: true,
			requireEmailVerification: false,
		},
		...(googleOAuthEnabled && {
			socialProviders: {
				google: {
					prompt: "select_account",
					clientId: googleClientId!,
					clientSecret: googleClientSecret!,
				},
			},
		}),
		trustedOrigins: request => resolveTrustedOriginsForFetchRequest(request),
		advanced: {
			useSecureCookies,
			...(authEnv.BETTER_AUTH_COOKIE_DOMAIN && {
				/**
				 * Only enable when web and API run on different subdomains of the same parent
				 * (e.g. app.example.com + api.example.com). On a single host (stg-qlegal…),
				 * omit BETTER_AUTH_COOKIE_DOMAIN to avoid duplicate/stale cookies on .quanbyai.com.
				 */
				crossSubDomainCookies: {
					enabled: true,
					domain: authEnv.BETTER_AUTH_COOKIE_DOMAIN,
				},
			}),
		},
		plugins: [
			oauthStateCleanupPlugin(),
			openAPI({
				path: "/reference",
			}),
		],
	})
}

/**
 * Default Better Auth instance.
 * This is the shared instance used across all apps.
 *
 * Lazy initialization to ensure environment variables are loaded before creating the instance.
 */
const authByBaseURL = new Map<string, ReturnType<typeof betterAuth>>()

function cacheKeyForBaseURL(baseURL: string | undefined): string {
	return baseURL ?? "__default__"
}

/**
 * Clear the cached auth instance. Call this when configuration changes.
 */
export function clearAuthCache(): void {
	authByBaseURL.clear()
}

export function getAuthForBaseURL(baseURL?: string): ReturnType<typeof betterAuth> {
	const key = cacheKeyForBaseURL(baseURL)
	const cached = authByBaseURL.get(key)
	if (cached) return cached

	const instance = createAuth(baseURL)
	authByBaseURL.set(key, instance)
	return instance
}

/** OAuth routes: use request origin in dev so state/redirect_uri match the browser tab. */
export function getAuthForRequest(req: IncomingMessage): ReturnType<typeof betterAuth> {
	return getAuthForBaseURL(resolveBetterAuthBaseURLForRequest(req))
}

export function getAuth(): ReturnType<typeof betterAuth> {
	return getAuthForBaseURL(resolveBetterAuthBaseURL())
}

/**
 * Inferred Session type from Better Auth.
 * Export this so web app can use the correct types matching backend config.
 */
export type Session = ReturnType<typeof getAuth>["$Infer"]["Session"]
