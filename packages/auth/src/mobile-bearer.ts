import type { BetterAuthPlugin } from "better-auth"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { bearer } from "better-auth/plugins"

/**
 * Header the Flutter app already sends on every request, including sign-in
 * (`apps/mobile/lib/services/api/api_client.dart`). Value is the literal `mobile`.
 *
 * Why this signal, not `X-Qlegal-Platform-Id`: the platform header is a tenant marker
 * (`notarioph`) and is not unique to the phone. `X-Qlegal-Client: mobile` is the app's
 * explicit "this is the phone" header; the web app does not send it.
 *
 * A request counts as native only when ALL of these hold:
 * 1. `X-Qlegal-Client: mobile` is present;
 * 2. there is no `Origin`;
 * 3. there is no `Sec-Fetch-Site` and no `Sec-Fetch-Mode`.
 *
 * Why (2) alone is not enough: browsers send `Origin` on CORS and on non-GET
 * same-origin requests, but a **same-origin GET sends no `Origin`**. A page on the web
 * host (the Next `/api` rewrite keeps `/api` same-origin in dev) could therefore call
 * `get-session` with the spoofed header and read the refreshed token. Every modern
 * browser also attaches `Sec-Fetch-Site` / `Sec-Fetch-Mode` to every request, and they
 * are forbidden header names: page JavaScript cannot set, remove or forge them. The
 * Flutter app (Dio on `dart:io` `HttpClient`) sends neither; it only sends the
 * headers it is given.
 *
 * Limits: this is still a request-header heuristic. A non-browser client (curl, a
 * script) can send the mobile header with no `Origin` and no `Sec-Fetch-*`, and gets a
 * token, but it must already hold valid credentials to obtain one. An old browser
 * that sends no `Sec-Fetch-*` and no `Origin` on a same-origin GET is not covered by
 * (3); the CORS expose-header removal and the web proxy stripping the mobile header
 * (`apps/web/proxy-api-headers.ts`) cover that residual case. A same-origin XSS can
 * read the session cookie's effects anyway.
 *
 * Independent of the signal, `set-auth-token` is removed from
 * `Access-Control-Expose-Headers` on every path, and is not in `CORS_EXPOSED_HEADERS`,
 * so cross-origin JavaScript can never read it.
 */
export const MOBILE_CLIENT_HEADER = "x-qlegal-client"
export const MOBILE_CLIENT_VALUE = "mobile"

/** True when the request carries a non-empty `Origin` (including the literal `null`). */
export function hasRequestOrigin(
	headers: Headers | Record<string, unknown> | null | undefined
): boolean {
	const origin = requestHeader(headers, "origin")
	return origin !== null && origin.trim() !== ""
}

/** True when a browser stamped the request with `Sec-Fetch-Site` or `Sec-Fetch-Mode`. */
export function hasFetchMetadata(
	headers: Headers | Record<string, unknown> | null | undefined
): boolean {
	return (
		(requestHeader(headers, "sec-fetch-site")?.trim() ?? "") !== "" ||
		(requestHeader(headers, "sec-fetch-mode")?.trim() ?? "") !== ""
	)
}

/**
 * Native mobile client: `X-Qlegal-Client: mobile`, no `Origin`, and no `Sec-Fetch-*`.
 * A browser request that spoofs the mobile header is rejected: cross-origin and
 * non-GET requests carry `Origin`, and every browser request (including a same-origin
 * GET, which has no `Origin`) carries the unforgeable `Sec-Fetch-*` headers.
 */
export function isMobileAuthClient(
	headers: Headers | Record<string, unknown> | null | undefined
): boolean {
	if (hasRequestOrigin(headers)) return false
	if (hasFetchMetadata(headers)) return false
	return requestHeader(headers, MOBILE_CLIENT_HEADER)?.trim().toLowerCase() === MOBILE_CLIENT_VALUE
}

/** The unsigned session token: the substring before the first `.` of a signed cookie value. */
export function unsignedSessionToken(value: string): string {
	const trimmed = value.trim()
	const dot = trimmed.indexOf(".")
	return dot === -1 ? trimmed : trimmed.slice(0, dot)
}

/** First matching `name=value` in a Cookie header, URL-decoded when possible. */
export function cookieValue(cookieHeader: string, name: string): string | undefined {
	for (const part of cookieHeader.split(";")) {
		const eq = part.indexOf("=")
		if (eq === -1) continue
		if (part.slice(0, eq).trim() !== name) continue
		const raw = part.slice(eq + 1).trim()
		try {
			return decodeURIComponent(raw)
		} catch {
			return raw
		}
	}
	return undefined
}

export function bearerTokenFromAuthorization(
	authorization: string | null | undefined
): string | undefined {
	if (!authorization) return undefined
	const match = authorization.match(/^Bearer\s+(\S+)/i)
	return match?.[1]
}

export function withoutExposedSetAuthToken(expose: string | null | undefined): string | undefined {
	if (!expose) return undefined
	const kept = expose
		.split(",")
		.map(header => header.trim())
		.filter(header => header && header.toLowerCase() !== "set-auth-token")
	return kept.length ? kept.join(", ") : undefined
}

function requestHeader(
	headers: Headers | Record<string, unknown> | null | undefined,
	name: string
): string | null {
	if (!headers) return null
	if (headers instanceof Headers) return headers.get(name)
	const lower = name.toLowerCase()
	for (const [key, value] of Object.entries(headers)) {
		if (key.toLowerCase() === lower && typeof value === "string") return value
	}
	return null
}

type HookContext = {
	headers?: Headers | Record<string, unknown>
	getHeader?: (key: string) => string | null
	setHeader?: (key: string, value: string) => void
	responseHeaders?: Headers
	context?: {
		authCookies?: { sessionToken?: { name?: string } }
		responseHeaders?: Headers
	}
}

function headerFrom(ctx: HookContext, name: string): string | null {
	const fromGetter = ctx.getHeader?.(name)
	if (fromGetter !== undefined && fromGetter !== null) return fromGetter
	return requestHeader(ctx.headers, name)
}

/** Request headers as a Headers object, including values only visible via getHeader. */
function headersFrom(ctx: HookContext): Headers {
	const headers = new Headers(ctx.headers instanceof Headers ? ctx.headers : undefined)
	if (ctx.headers && !(ctx.headers instanceof Headers)) {
		for (const [key, value] of Object.entries(ctx.headers)) {
			if (typeof value === "string") headers.set(key, value)
		}
	}
	for (const name of [MOBILE_CLIENT_HEADER, "origin", "sec-fetch-site", "sec-fetch-mode"]) {
		const value = ctx.getHeader?.(name)
		if (value !== undefined && value !== null && !headers.has(name)) headers.set(name, value)
	}
	return headers
}

/**
 * Better Auth's stock `bearer()` plugin, with three product rules on top:
 *
 * D1. `requireSignature: true` — a raw `session.token` from the database cannot
 *     authenticate. Only the HMAC-signed form (the value `set-auth-token` carries)
 *     is accepted.
 * D2. The stock after-hook always copies the session cookie into `set-auth-token`
 *     and exposes that header. We keep `set-auth-token` only for native mobile
 *     clients ({@link isMobileAuthClient}: header, no `Origin`, no `Sec-Fetch-*`). The
 *     CORS expose entry is stripped on every path, including native.
 * D3. If a request presents both a session cookie and a Bearer token, and their
 *     unsigned session tokens differ, the request is rejected with 401. A match
 *     (the Flutter client may send both, with the same token) proceeds. The
 *     mismatch check runs *before* the stock bearer hook, which would otherwise
 *     overwrite the request cookie with the bearer token and silently switch identity.
 */
export function mobileBearerPlugin(): BetterAuthPlugin {
	const inner = bearer({ requireSignature: true })
	return {
		...inner,
		hooks: {
			before: [
				{
					matcher: () => true,
					handler: createAuthMiddleware(async (ctx: HookContext) => {
						const bearerToken = bearerTokenFromAuthorization(headerFrom(ctx, "authorization"))
						if (!bearerToken) return
						const cookieName = ctx.context?.authCookies?.sessionToken?.name
						if (!cookieName) return
						const cookieHeader = headerFrom(ctx, "cookie")
						if (!cookieHeader) return
						const cookieToken = cookieValue(cookieHeader, cookieName)
						if (!cookieToken) return
						if (unsignedSessionToken(cookieToken) !== unsignedSessionToken(bearerToken)) {
							throw new APIError("UNAUTHORIZED", {
								message: "Cookie and bearer session tokens do not match",
							})
						}
					}),
				},
				...(inner.hooks?.before ?? []),
			],
			after: [
				...(inner.hooks?.after ?? []),
				{
					matcher: () => true,
					handler: createAuthMiddleware(async (ctx: HookContext) => {
						// Mutate the dispatch accumulator. Hook-local `responseHeaders.delete`
						// is not applied by mergeResponseHeaders, which only sets/appends.
						const accumulated = ctx.context?.responseHeaders
						const next = withoutExposedSetAuthToken(
							accumulated?.get("Access-Control-Expose-Headers")
						)
						if (next) {
							accumulated?.set("Access-Control-Expose-Headers", next)
						} else {
							accumulated?.delete("Access-Control-Expose-Headers")
						}
						const requestHeaders = headersFrom(ctx)
						if (isMobileAuthClient(requestHeaders)) return
						accumulated?.delete("set-auth-token")
						ctx.responseHeaders?.delete("set-auth-token")
					}),
				},
			],
		},
	}
}
