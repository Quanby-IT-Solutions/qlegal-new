import { AsyncLocalStorage } from "node:async_hooks"

export const DEFAULT_PLATFORM_ID = "qlegal"
export const NOTARIO_PLATFORM_ID = "notarioph"
export const PLATFORM_ID_HEADER = "x-qlegal-platform-id"
export const PLATFORM_ID_COOKIE_NAME = "qlegal.platform_id"

type HeaderValue = string | string[] | undefined
type HeaderBag = Headers | Record<string, HeaderValue>
const authPlatformContext = new AsyncLocalStorage<string>()

function headerValue(headers: HeaderBag | undefined, name: string): string | undefined {
	if (!headers) return undefined
	if (typeof Headers !== "undefined" && headers instanceof Headers) {
		return headers.get(name) ?? undefined
	}

	const record = headers as Record<string, HeaderValue>
	const exact = record[name]
	const lower = record[name.toLowerCase()]
	const value = exact ?? lower
	if (Array.isArray(value)) return value[0]
	return value
}

function normalizeHost(value: string | undefined): string {
	const host = value?.split(",", 1)[0]?.trim().toLowerCase() ?? ""
	return host.replace(/:\d+$/, "")
}

function hostFromUrl(value: string | undefined): string {
	const trimmed = value?.trim()
	if (!trimmed) return ""
	try {
		return new URL(trimmed).hostname.toLowerCase()
	} catch {
		return ""
	}
}

function platformFromHost(host: string): string | undefined {
	if (host === "notario.ph" || host.endsWith(".notario.ph") || host.includes("notario")) {
		return NOTARIO_PLATFORM_ID
	}
	if (host.includes("qlegal")) return DEFAULT_PLATFORM_ID
	return undefined
}

function platformCookieValue(headers: HeaderBag | undefined): string | undefined {
	const cookie = headerValue(headers, "cookie")
	if (!cookie) return undefined

	for (const part of cookie.split(";")) {
		const [rawName, ...rawValue] = part.trim().split("=")
		if (rawName !== PLATFORM_ID_COOKIE_NAME) continue
		const value = decodeURIComponent(rawValue.join("=")).trim()
		if (value === DEFAULT_PLATFORM_ID || value === NOTARIO_PLATFORM_ID) return value
	}

	return undefined
}

/**
 * The platform the request names, or `null` when nothing in it does.
 *
 * Callers that are *reading* a request can safely assume `qlegal` — see
 * {@link resolvePlatformIdFromHeaders}. Callers that are *writing* platform ownership (the
 * session-create hook) must not: guessing there binds a session to the wrong platform, and
 * `SessionContextService` then rejects every subsequent request from the real platform with
 * a bare 401. Those callers need to know that the request was silent so they can fall back
 * to something true — the signing-in user's own platform — rather than to a default.
 */
export function resolvePlatformIdFromHeadersOrNull(headers?: HeaderBag): string | null {
	const explicit = headerValue(headers, PLATFORM_ID_HEADER)?.trim()
	if (explicit) return explicit

	const originPlatformId = platformFromHost(hostFromUrl(headerValue(headers, "origin")))
	if (originPlatformId) return originPlatformId

	const refererPlatformId = platformFromHost(hostFromUrl(headerValue(headers, "referer")))
	if (refererPlatformId) return refererPlatformId

	const forwardedHost = headerValue(headers, "x-forwarded-host")
	const host = normalizeHost(forwardedHost ?? headerValue(headers, "host"))
	const hostPlatformId = platformFromHost(host)
	if (hostPlatformId) return hostPlatformId

	const cookiePlatformId = platformCookieValue(headers)
	if (cookiePlatformId) return cookiePlatformId

	return null
}

export function resolvePlatformIdFromHeaders(headers?: HeaderBag): string {
	return resolvePlatformIdFromHeadersOrNull(headers) ?? DEFAULT_PLATFORM_ID
}

export function runWithAuthPlatformContext<T>(
	headers: HeaderBag | undefined,
	callback: () => T
): T {
	return authPlatformContext.run(resolvePlatformIdFromHeaders(headers), callback)
}

export function setCurrentAuthPlatformContext(headers: HeaderBag | undefined): void {
	authPlatformContext.enterWith(resolvePlatformIdFromHeaders(headers))
}

export function getCurrentAuthPlatformId(): string {
	return authPlatformContext.getStore() ?? DEFAULT_PLATFORM_ID
}
