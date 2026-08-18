import { NextResponse, type NextRequest } from "next/server"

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

function isExactPathOrSubpath(pathname: string, allowedPath: string): boolean {
	return pathname === allowedPath || pathname.startsWith(`${allowedPath}/`)
}

const MFA_BYPASS_PATHS = [
	"/_next",
	"/login",
	"/register",
	"/forgot-password",
	"/reset-password",
	"/admin/signin",
	"/superadmin",
	"/warehouse/signin",
	"/talk-to-sales",
	"/order-form",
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
	"/superadmin",
	"/warehouse",
	"/login",
	"/register",
	"/forgot-password",
	"/reset-password",
	"/mfa",
	"/verify-email",
	"/talk-to-sales",
	"/order-form",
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

function redirectToMfa(req: NextRequest): NextResponse {
	const next = req.nextUrl.clone()
	next.pathname = "/mfa"
	next.search = ""
	return NextResponse.redirect(next)
}

/** Maintenance + MFA gates (imports `@/env`). Called only after legacy-Safari short-circuit. */
export async function runAppProxyGates(req: NextRequest): Promise<NextResponse> {
	const { pathname } = req.nextUrl

	if (!isMaintenanceBypass(pathname)) {
		const envOn = env.MAINTENANCE_MODE?.toLowerCase() === "true"
		const dbOn = env.NODE_ENV === "development" ? false : await isDbMaintenanceOn()
		if (envOn || dbOn) {
			const next = req.nextUrl.clone()
			next.pathname = "/maintenance"
			next.search = ""
			return NextResponse.rewrite(next)
		}
	}

	if (isAllowedPath(pathname)) return NextResponse.next()

	if (!hasLikelyAuthCookie(req)) return NextResponse.next()

	const base = nestApiBase()
	const version = env.NEXT_PUBLIC_API_VERSION.replace(/^\//, "")
	const url = `${base}/${version}/email/mfa/status`

	try {
		const cookie = req.headers.get("cookie") ?? ""
		const res = await fetch(url, {
			headers: cookie ? { cookie } : undefined,
			cache: "no-store",
			signal: AbortSignal.timeout(env.NODE_ENV === "development" ? 800 : 3000),
		})
		if (!res.ok) return redirectToMfa(req)
		const data = (await res.json()) as { mfaVerified?: boolean } | null
		if (data?.mfaVerified !== true) return redirectToMfa(req)
	} catch {
		return redirectToMfa(req)
	}

	return NextResponse.next()
}
