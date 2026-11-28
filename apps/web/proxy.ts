import { NextResponse, type NextRequest } from "next/server"

/**
 * Keep this file's unsupported-browser short-circuit free of `@/env` and other heavy
 * imports. Unhandled throws in `proxy` become empty 500s in Next.js 16.
 * `browser-support` is dependency-free by design, so it is safe to pull in here.
 */
import { detectUnsupportedBrowser, type UnsupportedBrowser } from "@/core/lib/browser-support"
import { renderUnsupportedBrowserHtml } from "@/core/lib/unsupported-browser-html"

import { forwardAdminPathname } from "./proxy-admin-path"
import { stripNativeClientHeadersFromApi } from "./proxy-api-headers"

const NEXT_ROUTER_VARY_HEADERS = [
	"RSC",
	"Next-Router-State-Tree",
	"Next-Router-Prefetch",
	"Next-Url",
	"Purpose",
	"Accept",
] as const

function unsupportedBrowserResponse(info: UnsupportedBrowser | null = null): NextResponse {
	return new NextResponse(renderUnsupportedBrowserHtml(info), {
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
		// Sentry browser-event tunnel (see next.config.ts `tunnelRoute`) — must reach
		// the rewrite untouched by maintenance/MFA gates or Sentry loses the event.
		if (pathname.startsWith("/monitoring")) {
			return NextResponse.next()
		}

		// Dedicated page / static file — never run maintenance or MFA gates.
		if (pathname === "/unsupported-browser" || pathname === "/unsupported-browser.html") {
			return unsupportedBrowserResponse()
		}

		// `/crl/*` is the CRL distribution point in issued certificates. Validators
		// (Acrobat, Windows, OpenSSL) send arbitrary user agents; never answer them
		// with the unsupported-browser page.
		if (
			!pathname.startsWith("/_next/") &&
			!pathname.startsWith("/api/") &&
			!pathname.startsWith("/crl/")
		) {
			const unsupported = detectUnsupportedBrowser(ua)
			if (unsupported) return unsupportedBrowserResponse(unsupported)
		}

		// Lazy-load env-dependent gates so a validation/import failure cannot
		// block the unsupported-browser short-circuit above.
		const { runAppProxyGates } = await import("./proxy-app-gates")
		return hardenNextRouteResponse(
			req,
			stripNativeClientHeadersFromApi(req, forwardAdminPathname(req, await runAppProxyGates(req)))
		)
	} catch (error) {
		console.error("[proxy] unhandled error", error)
		// Caught errors never reach instrumentation's onRequestError, so report here.
		// Lazy import keeps this file's "no heavy top-level imports" rule intact.
		try {
			const Sentry = await import("@sentry/nextjs")
			Sentry.captureException(error)
		} catch {
			// Reporting must never break the fallback response.
		}
		const unsupported = detectUnsupportedBrowser(ua)
		if (unsupported) return unsupportedBrowserResponse(unsupported)
		return hardenNextRouteResponse(
			req,
			stripNativeClientHeadersFromApi(req, forwardAdminPathname(req, NextResponse.next()))
		)
	}
}

export const config = {
	matcher: [
		"/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|map|txt|woff|woff2|ttf)$).*)",
		// T-008 review LOW 2: every /admin path, even one ending in a static extension, so the
		// admin-path header is always set or stripped here and never passed through from a client.
		"/admin",
		"/admin/:path*",
	],
}
