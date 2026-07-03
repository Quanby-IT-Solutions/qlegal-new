import { createHmac } from "node:crypto"

import { env } from "@/config/env.config"

const DEFAULT_SANDBOX_BASE_URL = "https://sandbox.api.visa.com"

export function visaSrcEnabled(): boolean {
	return env.VISA_SRC_ENABLED === "true"
}

export function visaSrcConfigured(): boolean {
	if (!visaSrcEnabled()) return false
	return Boolean(
		env.VISA_SRC_API_KEY?.trim() &&
			env.VISA_SRC_SHARED_SECRET?.trim() &&
			env.VISA_SRC_CLIENT_ID?.trim() &&
			env.VISA_SRC_DPA_ID?.trim()
	)
}

/** Local dev mock only when sandbox credentials are not configured. */
export function visaSrcDevSimulateEnabled(): boolean {
	if (env.NODE_ENV !== "development") return false
	if (visaSrcConfigured()) return false
	return env.VISA_SRC_DEV_SIMULATE_AUTH === "true" || env.VISA_SRC_ENABLED === "true"
}

/** True when all four sandbox credentials are present — use live Visa SRC HTTP. */
export function visaSrcUsesLiveApi(): boolean {
	return visaSrcConfigured()
}

export function visaSrcApiBaseUrl(): string {
	const raw = env.VISA_SRC_BASE_URL?.trim() || DEFAULT_SANDBOX_BASE_URL
	return raw.replace(/\/$/, "")
}

export function visaSrcClientId(): string {
	const id = env.VISA_SRC_CLIENT_ID?.trim()
	if (!id) throw new Error("VISA_SRC_CLIENT_ID is not configured")
	return id
}

export function visaSrcDpaId(): string {
	const id = env.VISA_SRC_DPA_ID?.trim()
	if (!id) throw new Error("VISA_SRC_DPA_ID is not configured")
	return id
}

function visaSrcXPayResourcePath(resourcePath: string): string {
	const withoutQuery = resourcePath.includes("?") ? resourcePath.slice(0, resourcePath.indexOf("?")) : resourcePath
	const trimmed = withoutQuery.replace(/^\/+/, "")
	// Visa x-pay-token skips the first URL path segment (e.g. /src/v1/... → v1/...).
	const segments = trimmed.split("/").filter(Boolean)
	if (segments.length <= 1) return trimmed
	return segments.slice(1).join("/")
}

function buildVisaSrcQueryString(existingQuery: string | undefined, apiKey: string): string {
	const params = new URLSearchParams(existingQuery?.replace(/^\?/, "") ?? "")
	params.set("apikey", apiKey)
	const sorted = [...params.entries()].sort(([a], [b]) => a.localeCompare(b))
	return sorted.map(([key, value]) => `${key}=${value}`).join("")
}

function buildXPayToken(resourcePath: string, queryString: string, requestBody: string): string {
	const apiKey = env.VISA_SRC_API_KEY?.trim()
	const sharedSecret = env.VISA_SRC_SHARED_SECRET?.trim()
	if (!apiKey || !sharedSecret) {
		throw new Error("VISA_SRC_API_KEY and VISA_SRC_SHARED_SECRET are required")
	}

	const timestamp = Math.floor(Date.now() / 1000)
	const xPayResourcePath = visaSrcXPayResourcePath(resourcePath)
	const preHashString = `${timestamp}${xPayResourcePath}${queryString}${requestBody}`
	const hash = createHmac("sha256", sharedSecret).update(preHashString, "utf8").digest("hex")
	return `xv2:${timestamp}:${hash}`
}

export async function visaSrcRequest<T>(
	resourcePath: string,
	options: RequestInit & { body?: string } = {}
): Promise<T> {
	const apiKey = env.VISA_SRC_API_KEY?.trim()
	if (!apiKey) throw new Error("VISA_SRC_API_KEY is not configured")

	const body = options.body ?? ""
	const queryIndex = resourcePath.indexOf("?")
	const resourceOnly = queryIndex >= 0 ? resourcePath.slice(0, queryIndex) : resourcePath
	const existingQuery = queryIndex >= 0 ? resourcePath.slice(queryIndex + 1) : undefined
	const queryString = buildVisaSrcQueryString(existingQuery, apiKey)
	const xPayToken = buildXPayToken(resourceOnly, queryString, body)
	const base = visaSrcApiBaseUrl()
	const pathWithQuery = `${resourceOnly}?${queryString}`
	const url = `${base}${pathWithQuery.startsWith("/") ? pathWithQuery : `/${pathWithQuery}`}`

	const response = await fetch(url, {
		...options,
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json",
			"x-pay-token": xPayToken,
			...(options.headers as Record<string, string> | undefined),
		},
	})

	if (!response.ok) {
		const errorText = await response.text()
		throw new Error(
			`Visa SRC API error: ${response.status} ${response.statusText} - ${errorText}`
		)
	}

	const text = await response.text()
	if (!text.trim()) return {} as T
	return JSON.parse(text) as T
}
