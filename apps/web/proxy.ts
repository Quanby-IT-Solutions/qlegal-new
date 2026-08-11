import { NextResponse, type NextRequest } from "next/server"

/**
 * Keep this file's Safari short-circuit free of `@/env` and other heavy imports.
 * Unhandled throws in `proxy` become empty 500s in Next.js 16.
 */
import { UNSUPPORTED_BROWSER_HTML } from "@/core/lib/unsupported-browser-html"

const NEXT_ROUTER_VARY_HEADERS = [
	"RSC",
	"Next-Router-State-Tree",
	"Next-Router-Prefetch",
	"Next-Url",
	"Purpose",
	"Accept",
] as const

function parseSafariVersion(userAgent: string): { major: number; minor: number } | null {
	const ua = userAgent.trim()
	if (!ua) return null

	const isIOS = /iPhone|iPad|iPod/i.test(ua)
	const isDesktopSafari =
		/Safari\//i.test(ua) &&
		!/Chrome\//i.test(ua) &&
		!/Chromium\//i.test(ua) &&
		!/CriOS\//i.test(ua) &&
		!/FxiOS\//i.test(ua) &&
		!/EdgiOS\//i.test(ua)

	if (!isDesktopSafari && !isIOS) return null

	const match = ua.match(/Version\/(\d+)(?:\.(\d+))?/i)
	if (!match) return null

	return {
		major: Number(match[1]),
		minor: Number(match[2] ?? "0"),
	}
}

function shouldBlockLegacySafari(userAgent: string | null): boolean {
	if (!userAgent) return false
	const version = parseSafariVersion(userAgent)
	if (!version) return false
	if (version.major < 15) return true
	if (version.major === 15 && version.minor < 1) return true
	return false
}

function unsupportedBrowserResponse(): NextResponse {
	return new NextResponse(UNSUPPORTED_BROWSER_HTML, {
		status: 200,
		headers: {
			"content-type": "text/html; charset=utf-8",
			"cache-control": "no-store",
		},
	})
}

function appendVary(response: NextResponse, values: readonly string[]): void {
	const existing = response.headers.get("vary")
	const seen = new Set(
		existing
			?.split(",")
			.map(value => value.trim())
			.filter(Boolean)
			.map(value => value.toLowerCase()) ?? []
	)
	const next =
		existing
			?.split(",")
			.map(value => value.trim())
			.filter(Boolean) ?? []

	for (const value of values) {
		if (seen.has(value.toLowerCase())) continue
		seen.add(value.toLowerCase())
		next.push(value)
	}

	if (next.length > 0) {
		response.headers.set("vary", next.join(", "))
	}
}

function isNextRouterDataRequest(req: NextRequest): boolean {
	if (req.nextUrl.searchParams.has("_rsc")) return true
	if (req.headers.get("rsc") === "1") return true
	if (req.headers.has("next-router-state-tree")) return true
	if (req.headers.get("next-router-prefetch") === "1") return true
	return req.headers.get("purpose")?.toLowerCase() === "prefetch"
}

function hardenNextRouteResponse(req: NextRequest, response: NextResponse): NextResponse {
	appendVary(response, NEXT_ROUTER_VARY_HEADERS)

	if (isNextRouterDataRequest(req)) {
		response.headers.set("cache-control", "private, no-store, max-age=0")
		response.headers.set("cdn-cache-control", "no-store")
		response.headers.set("surrogate-control", "no-store")
	}

	return response
}

export async function proxy(req: NextRequest) {
	const { pathname } = req.nextUrl
	const ua = req.headers.get("user-agent")

	try {
		// Dedicated page / static file — never run maintenance or MFA gates.
		if (pathname === "/unsupported-browser" || pathname === "/unsupported-browser.html") {
			return unsupportedBrowserResponse()
		}

		if (
			!pathname.startsWith("/_next/") &&
			!pathname.startsWith("/api/") &&
			shouldBlockLegacySafari(ua)
		) {
			return unsupportedBrowserResponse()
		}

		// Lazy-load env-dependent gates so a validation/import failure cannot
		// block the Safari short-circuit above.
		const { runAppProxyGates } = await import("./proxy-app-gates")
		return hardenNextRouteResponse(req, await runAppProxyGates(req))
	} catch (error) {
		console.error("[proxy] unhandled error", error)
		if (shouldBlockLegacySafari(ua)) {
			return unsupportedBrowserResponse()
		}
		return hardenNextRouteResponse(req, NextResponse.next())
	}
}

export const config = {
	matcher: [
		"/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|map|txt|woff|woff2|ttf)$).*)",
	],
}
