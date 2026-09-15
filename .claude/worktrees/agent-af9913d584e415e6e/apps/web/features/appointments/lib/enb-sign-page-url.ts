import { getAppUrl } from "@/core/lib/utils"

const LOCAL_HOST_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i

function normalizeBaseUrl(url: string): string {
	return url.replace(/\/$/, "")
}

/** Base URL principals can open on their phone (LAN, ngrok, or production — not ENP-only localhost). */
export function resolveEnbSignBaseUrl(): string {
	const configured = normalizeBaseUrl(getAppUrl())

	if (typeof window !== "undefined") {
		const origin = normalizeBaseUrl(window.location.origin)
		const onLocalDev = LOCAL_HOST_RE.test(origin)
		const configuredIsReachable = configured.length > 0 && !LOCAL_HOST_RE.test(configured)

		if (onLocalDev && configuredIsReachable) return configured
		if (!onLocalDev) return origin
	}

	return configured
}

export function buildEnbSignPageUrl(appointmentId: string): string {
	return `${resolveEnbSignBaseUrl()}/appointments/${encodeURIComponent(appointmentId)}/enb-sign`
}

export function isLocalhostEnbSignUrl(url: string): boolean {
	try {
		return LOCAL_HOST_RE.test(new URL(url).origin)
	} catch {
		return LOCAL_HOST_RE.test(url)
	}
}
