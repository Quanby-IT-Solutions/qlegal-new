import { NextResponse, type NextRequest } from "next/server"

import { isOperationsAdminPathAllowed } from "@repo/contracts"

import { OPERATIONS_ADMIN_HOME } from "@/features/admin/lib/operations-admin-path"
import { env } from "@/env"

function nestApiBase(): string {
	const internal = env.INTERNAL_API_BASE_URL?.replace(/\/$/, "")
	if (internal) return internal
	if (env.NODE_ENV === "development") {
		const proxyOrigin = env.BACKEND_PROXY_ORIGIN?.replace(/\/$/, "") ?? "http://127.0.0.1:3080"
		return `${proxyOrigin}/api`
	}
	return env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
}

/**
 * Absolute URL for proxy redirects. Behind nginx, `req.nextUrl` is often the
 * internal upstream (`localhost:3301`); using that for `rewrite()` makes Next
 * treat the destination as an external proxy target and 500s. Prefer public
 * forwarded host / configured app URL.
 */
function publicAbsoluteUrl(req: NextRequest, pathname: string): URL {
	const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim()
	const host = forwardedHost || req.headers.get("host")?.split(",")[0]?.trim()
	const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim()
	const proto =
		forwardedProto ||
		(req.nextUrl.protocol === "https:" || req.nextUrl.protocol === "http:"
			? req.nextUrl.protocol.replace(":", "")
			: "https")

	if (host && !host.startsWith("localhost") && !host.startsWith("127.0.0.1")) {
		return new URL(pathname, `${proto}://${host}`)
	}

	const appUrl = env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "")
	if (appUrl) {
		return new URL(pathname, `${appUrl}/`)
	}

	const next = req.nextUrl.clone()
	next.pathname = pathname
	next.search = ""
	return next
}

function isExactPathOrSubpath(pathname: string, allowedPath: string): boolean {
	return pathname === allowedPath || pathname.startsWith(`${allowedPath}/`)
}

const MFA_BYPASS_PATHS = [
	"/_next",
	"/login",
	"/register",
	"/forgot-password",
	"/reset-password",
	"/warehouse/signin",
	"/sales/signin",
	"/talk-to-sales",
	"/order-form",
	"/enp-partner-network",
	"/join",
	"/oauth/callback",
	"/mfa",
	"/verify-email",
]

function isAllowedPath(pathname: string): boolean {
	if (pathname === "/favicon.ico") return true
	if (pathname === "/unsupported-browser") return true
	if (pathname === "/unsupported-browser.html") return true
	if (pathname === "/") return true
	if (isExactPathOrSubpath(pathname, "/api")) return true
	if (MFA_BYPASS_PATHS.some(path => isExactPathOrSubpath(pathname, path))) return true
	return false
}

const MAINTENANCE_BYPASS_PREFIXES = [
	"/maintenance",
	"/unsupported-browser",
	"/unsupported-browser.html",
	"/admin",
	"/warehouse",
	"/accounting",
	"/sales",
	"/login",
	"/register",
	"/forgot-password",
	"/reset-password",
	"/mfa",
	"/verify-email",
	"/talk-to-sales",
	"/order-form",
	"/enp-partner-network",
	"/join",
	"/oauth",
	"/sso",
	"/onboarding",
]

function isMaintenanceBypass(pathname: string): boolean {
	if (pathname.startsWith("/_next/")) return true
	if (pathname === "/favicon.ico") return true
	if (pathname.startsWith("/api/")) return true
	return MAINTENANCE_BYPASS_PREFIXES.some(p => pathname === p || pathname.startsWith(`${p}/`))
}

const MAINTENANCE_STATUS_TTL_MS = 15_000
const MAINTENANCE_FETCH_TIMEOUT_MS = env.NODE_ENV === "development" ? 400 : 1500
let maintenanceStatusCache: { enabled: boolean; at: number } | null = null

const MFA_STATUS_TTL_MS = 15_000
/** Nest stamps `sessions.mfaVerifiedAt` once, so a verified session cookie never reverts. */
const MFA_VERIFIED_TTL_MS = 5 * 60_000
const MFA_FETCH_TIMEOUT_MS = env.NODE_ENV === "development" ? 800 : 3000
/**
 * T-008 review M4: on `/admin` paths the Operations Admin flag must be this fresh, so a role
 * change reaches the proxy within seconds even while the MFA status itself is cached longer.
 */
const ADMIN_ROLE_TTL_MS = 15_000
type MfaStatusCacheEntry = {
	enabled: boolean
	mfaVerified: boolean
	adminAllowList: boolean
	at: number
}
const mfaStatusCache = new Map<string, MfaStatusCacheEntry>()

function sessionCookieCacheKey(req: NextRequest): string | null {
	for (const c of req.cookies.getAll()) {
		const name = c.name.toLowerCase()
		if (
			name.includes("better-auth") ||
			name.includes("session_token") ||
			name.includes("session-token")
		) {
			return `${name}=${c.value}`
		}
	}
	return null
}

function isPrefetchRequest(req: NextRequest): boolean {
	const purpose = req.headers.get("purpose")?.toLowerCase()
	if (purpose === "prefetch") return true
	return req.headers.get("next-router-prefetch") === "1"
}

type EmailMfaStatusBody = { enabled?: boolean; mfaVerified?: boolean; adminAllowList?: boolean }

function shouldRedirectToMfa(status: EmailMfaStatusBody): boolean {
	return status.enabled === true && status.mfaVerified === false
}

function readCachedMfaStatus(
	cacheKey: string | null,
	maxAgeMs = Number.POSITIVE_INFINITY
): MfaStatusCacheEntry | null {
	if (!cacheKey) return null
	const cached = mfaStatusCache.get(cacheKey)
	if (!cached) return null
	const ttl = shouldRedirectToMfa(cached) ? MFA_STATUS_TTL_MS : MFA_VERIFIED_TTL_MS
	const age = Date.now() - cached.at
	if (age >= ttl) {
		mfaStatusCache.delete(cacheKey)
		return null
	}
	// Too old for this caller (an /admin role check), but still a valid stale fallback.
	if (age >= maxAgeMs) return null
	return cached
}

function writeCachedMfaStatus(cacheKey: string | null, body: EmailMfaStatusBody): void {
	if (!cacheKey || body.enabled === undefined || body.mfaVerified === undefined) return
	mfaStatusCache.set(cacheKey, {
		enabled: body.enabled,
		mfaVerified: body.mfaVerified,
		adminAllowList: body.adminAllowList === true,
		at: Date.now(),
	})
}

/** Test-only: clears in-memory MFA status cache between vitest cases. */
export function resetMfaStatusCacheForTests(): void {
	mfaStatusCache.clear()
}

/** Test-only: clears in-memory maintenance status cache between vitest cases. */
export function resetMaintenanceStatusCacheForTests(): void {
	maintenanceStatusCache = null
}

async function isDbMaintenanceOn(): Promise<boolean> {
	const now = Date.now()
	if (maintenanceStatusCache && now - maintenanceStatusCache.at < MAINTENANCE_STATUS_TTL_MS) {
		return maintenanceStatusCache.enabled
	}
	const base = nestApiBase()
	const version = env.NEXT_PUBLIC_API_VERSION.replace(/^\//, "")
	try {
		const res = await fetch(`${base}/${version}/maintenance/status`, {
			headers: { accept: "application/json" },
			cache: "no-store",
			signal: AbortSignal.timeout(MAINTENANCE_FETCH_TIMEOUT_MS),
		})
		if (!res.ok) {
			maintenanceStatusCache = { enabled: false, at: now }
			return false
		}
		const data = (await res.json()) as { enabled?: boolean } | null
		const enabled = data?.enabled === true
		maintenanceStatusCache = { enabled, at: now }
		return enabled
	} catch {
		maintenanceStatusCache = { enabled: false, at: now }
		return false
	}
}

function hasLikelyAuthCookie(req: NextRequest): boolean {
	for (const c of req.cookies.getAll()) {
		const name = c.name.toLowerCase()
		if (name.includes("better-auth")) return true
		if (name.includes("session_token") || name.includes("session-token")) return true
	}
	return false
}

function isAdminPath(pathname: string): boolean {
	return isExactPathOrSubpath(pathname, "/admin")
}

/**
 * T-008 QA (B): `/dashboard` sends Operations Admin to the QChat inbox. The page's own
 * `redirect()` runs inside a streamed render, so a hard load stuck on "Loading your workspace";
 * redirecting here, before any rendering, avoids that. The page keeps its redirect as a fallback.
 */
function isDashboardPath(pathname: string): boolean {
	return pathname === "/dashboard" || pathname === "/dashboard/"
}

/** Paths whose gate depends on the role, so the cached role must be fresh (≤ 15 s). */
function isRoleGatedPath(pathname: string): boolean {
	return isAdminPath(pathname) || isDashboardPath(pathname)
}

/**
 * T-008 review M4 (plan RB3): every `/admin` request, including RSC fetches and prefetches,
 * from an account the server reports as Operations Admin (`adminAllowList`, from its DB role)
 * is redirected to the QChat inbox unless the path is on the shared allow-list.
 */
function operationsAdminRedirect(
	req: NextRequest,
	status: EmailMfaStatusBody
): NextResponse | null {
	const { pathname } = req.nextUrl
	if (status.adminAllowList !== true) return null
	if (!isDashboardPath(pathname)) {
		if (!isAdminPath(pathname) || isOperationsAdminPathAllowed(pathname)) return null
	}
	const next = req.nextUrl.clone()
	next.pathname = OPERATIONS_ADMIN_HOME
	next.search = ""
	return NextResponse.redirect(next)
}

/** MFA first, then the Operations Admin allow-list. */
function gateForStatus(req: NextRequest, status: EmailMfaStatusBody): NextResponse {
	if (shouldRedirectToMfa(status)) return redirectToMfa(req)
	return operationsAdminRedirect(req, status) ?? NextResponse.next()
}

function redirectToMfa(req: NextRequest): NextResponse {
	const next = req.nextUrl.clone()
	next.pathname = "/mfa"
	next.search = ""
	return NextResponse.redirect(next)
}

async function fetchEmailMfaStatus(
	req: NextRequest,
	opts?: { timeoutMs?: number }
): Promise<EmailMfaStatusBody | null> {
	const base = nestApiBase()
	const version = env.NEXT_PUBLIC_API_VERSION.replace(/^\//, "")
	const url = `${base}/${version}/email/mfa/status`
	const cookie = req.headers.get("cookie") ?? ""
	const res = await fetch(url, {
		headers: cookie ? { cookie } : undefined,
		cache: "no-store",
		signal: AbortSignal.timeout(opts?.timeoutMs ?? MFA_FETCH_TIMEOUT_MS),
	})
	if (!res.ok) return null
	return (await res.json()) as EmailMfaStatusBody
}

/** Maintenance + MFA gates (imports `@/env`). Called only after legacy-Safari short-circuit. */
export async function runAppProxyGates(req: NextRequest): Promise<NextResponse> {
	const { pathname } = req.nextUrl

	if (!isMaintenanceBypass(pathname)) {
		const envOn = env.MAINTENANCE_MODE?.toLowerCase() === "true"
		// Always consult the DB kill switch (incl. local/dev) so the admin UI toggle
		// rewrites to `/maintenance` instead of letting SSR crash on API 503s.
		// Fail-open inside `isDbMaintenanceOn` keeps a down backend from locking the site.
		const dbOn = await isDbMaintenanceOn()
		if (envOn || dbOn) {
			// Redirect (not rewrite): production nginx terminates TLS and forwards to an
			// internal host; rewrite to that internal absolute URL 500s, while a real
			// document request to `/maintenance` returns 200.
			return NextResponse.redirect(publicAbsoluteUrl(req, "/maintenance"))
		}
	}

	if (isAllowedPath(pathname)) return NextResponse.next()

	if (!hasLikelyAuthCookie(req)) return NextResponse.next()

	const cacheKey = sessionCookieCacheKey(req)
	const maxAgeMs = isRoleGatedPath(pathname) ? ADMIN_ROLE_TTL_MS : undefined
	const cached = readCachedMfaStatus(cacheKey, maxAgeMs)
	if (cached) return gateForStatus(req, cached)

	try {
		const data = await fetchEmailMfaStatus(req, {
			timeoutMs: isPrefetchRequest(req) ? 500 : undefined,
		})
		if (data) {
			writeCachedMfaStatus(cacheKey, data)
			return gateForStatus(req, data)
		}
	} catch {
		const stale = readCachedMfaStatus(cacheKey)
		if (stale) return gateForStatus(req, stale)
	}

	return NextResponse.next()
}
