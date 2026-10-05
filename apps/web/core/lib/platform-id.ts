import { env } from "@/env"

export const PLATFORM_ID_HEADER = "x-qlegal-platform-id"

export type PlatformId = "qlegal" | "notarioph"

function platformFromUrl(value: string): PlatformId {
	try {
		const host = new URL(value).hostname.toLowerCase()
		return host.includes("notario") ? "notarioph" : "qlegal"
	} catch {
		return "qlegal"
	}
}

export function getPlatformId(): PlatformId {
	return env.NEXT_PUBLIC_PLATFORM_ID ?? platformFromUrl(env.NEXT_PUBLIC_APP_URL)
}

export function applyPlatformHeader(headers: Headers): Headers {
	headers.set(PLATFORM_ID_HEADER, getPlatformId())
	return headers
}
