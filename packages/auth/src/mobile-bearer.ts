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
 * The header is accepted only when the request has **no `Origin`**. Browsers always
 * send `Origin` on a CORS request (and on same-origin scripted requests). Native
 * HTTP clients (Dio on Android/iOS) do not send `Origin` unless the app sets one.
 *
 * Limits: a non-browser client can omit `Origin` and spoof the header. A header can
 * also be spoofed; it is not a forbidden header. The real browser protection is:
 * 1. With an `Origin`, `set-auth-token` is stripped even if the mobile header is
 *    present, so a page on an allowed CORS origin cannot receive the bearer token.
 * 2. `set-auth-token` is removed from `Access-Control-Expose-Headers` on every
 *    path, including the native one. Cross-origin JavaScript cannot read it even
 *    if emission were to regress.
 * 3. CORS preflight does not allow `x-qlegal-client` (see `configureCors`), so a
 *    cross-origin page cannot send the spoofed header in the first place.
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

/**
 * Native mobile client: `X-Qlegal-Client: mobile` and no `Origin`.
 * A browser request that spoofs the mobile header still has an `Origin` and is rejected.
 */
export function isMobileAuthClient(
	headers: Headers | Record<string, unknown> | null | undefined
): boolean {
	if (hasRequestOrigin(headers)) return false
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
	for (const name of [MOBILE_CLIENT_HEADER, "origin"]) {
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
 *     clients ({@link isMobileAuthClient}: header present, no `Origin`). The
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
