import { NextResponse, type NextRequest } from "next/server"

/**
 * Keep this file's Safari short-circuit free of `@/env` and other heavy imports.
 * Unhandled throws in `proxy` become empty 500s in Next.js 16.
 */
import { UNSUPPORTED_BROWSER_HTML } from "@/core/lib/unsupported-browser-html"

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

export async function proxy(req: NextRequest) {
	const { pathname } = req.nextUrl
	const ua = req.headers.get("user-agent")

	try {
		// Dedicated page / static file — never run maintenance or MFA gates.
		if (
			pathname === "/unsupported-browser" ||
			pathname === "/unsupported-browser.html"
		) {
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
		return await runAppProxyGates(req)
	} catch (error) {
		console.error("[proxy] unhandled error", error)
		if (shouldBlockLegacySafari(ua)) {
			return unsupportedBrowserResponse()
		}
		return NextResponse.next()
	}
}

export const config = {
	matcher: [
		"/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|map|txt|woff|woff2|ttf)$).*)",
	],
}
