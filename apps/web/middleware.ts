import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"

function parseHostHeader(host: string): { hostname: string; port: string } | null {
	const match = host.match(/^([^:]+)(?::(\d+))?$/)
	if (!match?.[1]) return null
	return { hostname: match[1], port: match[2] ?? "3001" }
}

/** Bare RFC1918 / loopback IPv4 (not already *.nip.io). */
function isBarePrivateIpv4Host(hostname: string): boolean {
	if (hostname.endsWith(".nip.io")) return false
	const parts = hostname.split(".").map(part => Number(part))
	if (parts.length !== 4 || parts.some(part => Number.isNaN(part) || part < 0 || part > 255)) {
		return false
	}
	if (parts[0] === 10) return true
	if (parts[0] === 127) return true
	if (parts[0] === 192 && parts[1] === 168) return true
	if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true
	return false
}

/**
 * Dev LAN: redirect http://10.0.0.59:3001 → http://10.0.0.59.nip.io:3001
 * Google OAuth rejects private-IP redirect_uri; nip.io resolves to the same host.
 */
export function middleware(request: NextRequest) {
	const hostHeader = request.headers.get("host") ?? ""
	const parsed = parseHostHeader(hostHeader)

	if (
		process.env.NODE_ENV !== "production" &&
		parsed &&
		isBarePrivateIpv4Host(parsed.hostname)
	) {
		const redirectUrl = request.nextUrl.clone()
		redirectUrl.hostname = `${parsed.hostname}.nip.io`
		redirectUrl.port = parsed.port
		return NextResponse.redirect(redirectUrl)
	}

	const requestHeaders = new Headers(request.headers)
	if (hostHeader) {
		requestHeaders.set("x-forwarded-host", hostHeader)
	}

	const proto = request.nextUrl.protocol.replace(":", "")
	requestHeaders.set("x-forwarded-proto", proto)

	return NextResponse.next({
		request: { headers: requestHeaders },
	})
}

export const config = {
	matcher: ["/api/:path*", "/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
}
