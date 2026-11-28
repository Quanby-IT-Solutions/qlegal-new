import { NextResponse, type NextRequest } from "next/server"

/**
 * Request headers that identify the native mobile app to the backend auth plugin
 * (`packages/auth/src/mobile-bearer.ts`). A browser never legitimately sends them, and
 * with the backend's `set-auth-token` emission keyed off `X-Qlegal-Client: mobile`, a
 * page script on this host could otherwise ask the Next `/api` rewrite for a bearer.
 */
export const NATIVE_CLIENT_REQUEST_HEADERS = ["x-qlegal-client"] as const

function isApiPath(pathname: string): boolean {
	return pathname === "/api" || pathname.startsWith("/api/")
}

/**
 * Defence in depth for the web host (R5-1).
 *
 * Next rewrites (`next.config.ts` `rewrites()`) cannot remove a header from the proxied
 * upstream response, and a proxy/middleware response cannot delete one either, so
 * `set-auth-token` cannot be stripped on the way out here. This strips the cause instead:
 * the native-client request header is removed from every `/api/*` request before the
 * rewrite forwards it, so the backend never sees a browser claiming to be the phone and
 * never emits `set-auth-token` to it.
 *
 * Only for a pass-through response (`x-middleware-next: 1`); redirects and rewrites made
 * by an earlier gate are returned unchanged.
 */
export function stripNativeClientHeadersFromApi(
	req: NextRequest,
	response: NextResponse
): NextResponse {
	if (!isApiPath(req.nextUrl.pathname)) return response
	if (!NATIVE_CLIENT_REQUEST_HEADERS.some(name => req.headers.has(name))) return response
	if (response.headers.get("x-middleware-next") !== "1") return response

	const headers = new Headers(req.headers)
	for (const name of NATIVE_CLIENT_REQUEST_HEADERS) headers.delete(name)

	const next = NextResponse.next({ request: { headers } })
	response.headers.forEach((value, key) => {
		if (key.startsWith("x-middleware-")) return
		if (key === "set-cookie") next.headers.append(key, value)
		else next.headers.set(key, value)
	})
	return next
}
