export const DEFAULT_PLATFORM_ID = "qlegal"
export const NOTARIO_PLATFORM_ID = "notarioph"
export const PLATFORM_ID_HEADER = "x-qlegal-platform-id"

type HeaderValue = string | string[] | undefined
type HeaderBag = Headers | Record<string, HeaderValue>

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

export function resolvePlatformIdFromHeaders(headers?: HeaderBag): string {
	const explicit = headerValue(headers, PLATFORM_ID_HEADER)?.trim()
	if (explicit) return explicit

	const forwardedHost = headerValue(headers, "x-forwarded-host")
	const host = normalizeHost(forwardedHost ?? headerValue(headers, "host"))
	if (host === "notario.ph" || host.endsWith(".notario.ph") || host.includes("notario")) {
		return NOTARIO_PLATFORM_ID
	}

	return DEFAULT_PLATFORM_ID
}
