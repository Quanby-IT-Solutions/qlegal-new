import "server-only"

import { cache } from "react"

import { env } from "@/env"

const DEFAULT_API_VERSION = "v1"

/**
 * Nest `/api` base for server-side fetches.
 *
 * Prefer INTERNAL_API_BASE_URL (Docker). In local dev, call Nest directly via
 * BACKEND_PROXY_ORIGIN so SSR never self-fetches through Next (`:3001` → rewrite
 * → `:3080`), which can hang the Turbopack/Webpack process for minutes.
 */
function nestApiBase(): string {
	const internal = env.INTERNAL_API_BASE_URL?.replace(/\/$/, "")
	if (internal) return internal
	if (env.NODE_ENV === "development") {
		const proxyOrigin = env.BACKEND_PROXY_ORIGIN?.replace(/\/$/, "") ?? "http://127.0.0.1:3080"
		return `${proxyOrigin}/api`
	}
	return env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
}

/**
 * Get the versioned API URL for server-side fetches.
 */
export const getServerApiUrl = cache(() => {
	const baseUrl = nestApiBase()
	const version = (env.NEXT_PUBLIC_API_VERSION || DEFAULT_API_VERSION).replace(/^\//, "")
	return `${baseUrl}/${version}`
})

/**
 * Get the auth URL for server-side fetches.
 */
export const getServerAuthUrl = cache(() => {
	return `${getServerApiUrl()}/auth`
})
