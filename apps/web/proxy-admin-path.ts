import { NextResponse, type NextRequest } from "next/server"

/**
 * T-008 review M4 (plan RB3): request header carrying the real `/admin` pathname to the admin
 * layout, which enforces the Operations Admin allow-list on the server. The proxy always
 * overwrites it, so a value sent by the browser never reaches the layout.
 */
export const ADMIN_PATHNAME_HEADER = "x-qlegal-admin-pathname"

function isAdminPath(pathname: string): boolean {
	return pathname === "/admin" || pathname.startsWith("/admin/")
}

/**
 * For a pass-through response on an `/admin` path, forward the pathname as a request header.
 * Redirects and rewrites (maintenance, MFA) are returned unchanged.
 */
export function forwardAdminPathname(req: NextRequest, response: NextResponse): NextResponse {
	const { pathname } = req.nextUrl
	const headers = new Headers(req.headers)
	headers.delete(ADMIN_PATHNAME_HEADER)
	if (isAdminPath(pathname)) headers.set(ADMIN_PATHNAME_HEADER, pathname)
	else if (!req.headers.has(ADMIN_PATHNAME_HEADER)) return response
	if (response.headers.get("x-middleware-next") !== "1") return response

	const next = NextResponse.next({ request: { headers } })
	response.headers.forEach((value, key) => {
		if (key.startsWith("x-middleware-")) return
		if (key === "set-cookie") next.headers.append(key, value)
		else next.headers.set(key, value)
	})
	return next
}
