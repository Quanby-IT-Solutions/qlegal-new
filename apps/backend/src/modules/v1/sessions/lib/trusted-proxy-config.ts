import { env } from "@/config/env.config"

import type { TrustedProxyConfig } from "./get-client-ip"

/**
 * The deployment's trusted proxy settings (`SESSION_TRUSTED_PROXY_HOPS`, `SESSION_TRUSTED_PROXY_CIDRS`),
 * in the shape `getLocationClientIp` takes. Same reading as the location gate uses, so every feature
 * that needs the real client address agrees on which hops are ours.
 */
export function trustedProxyConfigFromEnv(): TrustedProxyConfig {
	const hops = env.SESSION_TRUSTED_PROXY_HOPS
	const raw = env.SESSION_TRUSTED_PROXY_CIDRS
	const cidrs =
		typeof raw === "string"
			? raw
					.split(",")
					.map(entry => entry.trim())
					.filter(Boolean)
			: undefined
	return {
		hops: typeof hops === "number" && hops >= 1 ? hops : 1,
		cidrs: cidrs && cidrs.length > 0 ? cidrs : undefined,
	}
}
