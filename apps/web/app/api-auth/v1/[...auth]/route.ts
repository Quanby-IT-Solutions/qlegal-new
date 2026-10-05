import { NextResponse, type NextRequest } from "next/server"

const BACKEND_ORIGIN = (process.env.BACKEND_PROXY_ORIGIN ?? "http://127.0.0.1:3000").replace(
	/\/$/,
	""
)

const HOP_BY_HOP_HEADERS = new Set([
	"connection",
	"keep-alive",
	"proxy-authenticate",
	"proxy-authorization",
	"te",
	"trailer",
	"transfer-encoding",
	"upgrade",
])

interface AuthRouteContext {
	params: Promise<{
		auth?: string[]
	}>
}

function createBackendUrl(request: NextRequest, segments: string[]): URL {
	const backendUrl = new URL(`/api/v1/auth/${segments.map(encodeURIComponent).join("/")}`, BACKEND_ORIGIN)
	backendUrl.search = request.nextUrl.search
	return backendUrl
}

function createForwardHeaders(request: NextRequest, backendUrl: URL): Headers {
	const headers = new Headers(request.headers)
	headers.delete("connection")
	headers.delete("content-length")
	headers.delete("host")
	headers.set("x-forwarded-host", request.headers.get("host") ?? request.nextUrl.host)
	headers.set("x-forwarded-proto", request.nextUrl.protocol.replace(":", ""))
	headers.set("host", backendUrl.host)
	return headers
}

function getSetCookies(headers: Headers): string[] {
	const maybeWithGetSetCookie = headers as Headers & { getSetCookie?: () => string[] }
	const cookies = maybeWithGetSetCookie.getSetCookie?.()
	if (cookies?.length) return cookies

	const cookie = headers.get("set-cookie")
	return cookie ? [cookie] : []
}

function createResponseHeaders(backendResponse: Response): Headers {
	const headers = new Headers()

	for (const [name, value] of backendResponse.headers) {
		const lowerName = name.toLowerCase()
		if (lowerName === "set-cookie" || HOP_BY_HOP_HEADERS.has(lowerName)) continue
		headers.set(name, value)
	}

	for (const cookie of getSetCookies(backendResponse.headers)) {
		headers.append("set-cookie", cookie)
	}

	headers.set("x-qlegal-auth-proxy", "next-route")

	return headers
}

async function proxyAuthRequest(request: NextRequest, context: AuthRouteContext) {
	const { auth = [] } = await context.params
	const backendUrl = createBackendUrl(request, auth)
	const method = request.method.toUpperCase()
	const body = method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer()

	const backendResponse = await fetch(backendUrl, {
		body,
		headers: createForwardHeaders(request, backendUrl),
		method,
		redirect: "manual",
	})

	const responseBody =
		method === "HEAD" || backendResponse.status === 204 || backendResponse.status === 304
			? null
			: await backendResponse.arrayBuffer()

	return new NextResponse(responseBody, {
		headers: createResponseHeaders(backendResponse),
		status: backendResponse.status,
		statusText: backendResponse.statusText,
	})
}

export async function GET(request: NextRequest, context: AuthRouteContext) {
	return proxyAuthRequest(request, context)
}

export async function POST(request: NextRequest, context: AuthRouteContext) {
	return proxyAuthRequest(request, context)
}

export async function PUT(request: NextRequest, context: AuthRouteContext) {
	return proxyAuthRequest(request, context)
}

export async function PATCH(request: NextRequest, context: AuthRouteContext) {
	return proxyAuthRequest(request, context)
}

export async function DELETE(request: NextRequest, context: AuthRouteContext) {
	return proxyAuthRequest(request, context)
}
