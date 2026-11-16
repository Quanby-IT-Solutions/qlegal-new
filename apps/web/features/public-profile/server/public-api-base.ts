import "server-only"

import { env } from "@/env"

/** Backend origin + `/v1`, reachable from the Next server (same rule as the MFA status loader). */
export function publicApiBase(): string {
	const internal = env.INTERNAL_API_BASE_URL?.replace(/\/$/, "")
	let base: string
	if (internal) base = internal
	else if (env.NODE_ENV === "development") {
		const proxyOrigin = env.BACKEND_PROXY_ORIGIN?.replace(/\/$/, "") ?? "http://127.0.0.1:3080"
		base = `${proxyOrigin}/api`
	} else base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	return `${base}/${env.NEXT_PUBLIC_API_VERSION.replace(/^\//, "")}`
}
