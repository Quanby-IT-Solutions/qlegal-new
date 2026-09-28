import { randomUUID } from "node:crypto"

import { withProviderMetrics } from "@/common/metrics/observe-provider-call"
import { env } from "@/config/env.config"

import { EsnappedApiError, parseEsnappedProblem, summarizeEsnappedProblem } from "./esnapped-errors"
import { canonicalizeJson, esnappedTimestamp, signEsnappedRequest } from "./esnapped-signing"

export const ESNAPPED_REQUEST_TIMEOUT_MS = 20_000
/** Refresh the bearer this long before `expires_in` elapses. */
const TOKEN_REFRESH_SKEW_MS = 60_000

/** Outbound calls need base URL + merchant login + HMAC secret. */
export function esnappedConfigured(): boolean {
	return Boolean(
		env.ESNAPPED_API_URL?.trim() &&
		env.ESNAPPED_USERNAME?.trim() &&
		env.ESNAPPED_PASSWORD?.trim() &&
		env.ESNAPPED_HMAC_SECRET?.trim()
	)
}

/** Feature flag + credentials: quotes are billed through e-Snapped instead of the wallet. */
export function esnappedEnabled(): boolean {
	return env.ESNAPPED_ENABLED === "true" && esnappedConfigured()
}

function esnappedBaseUrl(): string {
	const raw = env.ESNAPPED_API_URL?.trim() ?? ""
	if (!raw) throw new Error("ESNAPPED_API_URL is not configured")
	return raw.replace(/\/$/, "")
}

function requireEnv(name: "ESNAPPED_USERNAME" | "ESNAPPED_PASSWORD" | "ESNAPPED_HMAC_SECRET") {
	const value = env[name]?.trim()
	if (!value) throw new Error(`${name} is not configured`)
	return value
}

type CachedToken = { token: string; expiresAtMs: number }
let cachedToken: CachedToken | null = null
let inflightAuth: Promise<string> | null = null

export function resetEsnappedTokenCacheForTests(): void {
	cachedToken = null
	inflightAuth = null
}

type AuthResponse = {
	access_token: string
	token_type?: string
	expires_in?: number
	scope?: string
}

async function authenticate(): Promise<string> {
	const body = JSON.stringify({
		username: requireEnv("ESNAPPED_USERNAME"),
		password: requireEnv("ESNAPPED_PASSWORD"),
	})
	const data = await rawRequest<AuthResponse>("POST", "/api/v1/auth", body, {})
	const token = data.access_token?.trim()
	if (!token) throw new EsnappedApiError("e-Snapped auth returned no access_token", 502, null, null)
	const ttlMs = Math.max(30, data.expires_in ?? 900) * 1000
	cachedToken = { token, expiresAtMs: Date.now() + ttlMs - TOKEN_REFRESH_SKEW_MS }
	return token
}

async function getAccessToken(forceRefresh = false): Promise<string> {
	if (!forceRefresh && cachedToken && cachedToken.expiresAtMs > Date.now()) {
		return cachedToken.token
	}
	if (!inflightAuth) {
		inflightAuth = authenticate().finally(() => {
			inflightAuth = null
		})
	}
	return inflightAuth
}

async function rawRequest<T>(
	method: string,
	path: string,
	body: string,
	headers: Record<string, string>
): Promise<T> {
	return withProviderMetrics("esnapped", `${method} ${path.split("?")[0]}`, async () => {
		let response: Response
		try {
			response = await fetch(`${esnappedBaseUrl()}${path}`, {
				method,
				body: body || undefined,
				signal: AbortSignal.timeout(ESNAPPED_REQUEST_TIMEOUT_MS),
				headers: {
					Accept: "application/json",
					...(body ? { "Content-Type": "application/json" } : {}),
					...headers,
				},
			})
		} catch (e) {
			const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")
			throw new EsnappedApiError(
				timedOut
					? `e-Snapped request timed out after ${ESNAPPED_REQUEST_TIMEOUT_MS}ms on ${method} ${path}`
					: `e-Snapped request failed on ${method} ${path}: ${e instanceof Error ? e.message : String(e)}`,
				0,
				null,
				null
			)
		}

		const text = await response.text()
		if (!response.ok) {
			const problem = parseEsnappedProblem(text)
			throw new EsnappedApiError(
				`e-Snapped ${method} ${path} failed (${response.status}): ${summarizeEsnappedProblem(text)}`,
				response.status,
				problem?.code ?? null,
				problem?.traceId ?? null
			)
		}
		if (!text.trim()) return {} as T
		return JSON.parse(text) as T
	})
}

/**
 * Signed, authenticated request. JSON bodies are sent in canonical form so the bytes
 * signed are exactly the bytes sent. Retries once with a fresh token on 401 token errors.
 */
export async function esnappedRequest<T>(
	method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
	path: string,
	options: { body?: unknown; idempotencyKey?: string } = {}
): Promise<T> {
	const body = options.body === undefined ? "" : canonicalizeJson(options.body)
	const secret = requireEnv("ESNAPPED_HMAC_SECRET")

	const send = async (token: string) => {
		const timestamp = esnappedTimestamp()
		return rawRequest<T>(method, path, body, {
			"Authorization": `Bearer ${token}`,
			"X-Timestamp": timestamp,
			"X-Signature": signEsnappedRequest({ method, path, body, timestamp, secret }),
			"X-Correlation-ID": randomUUID(),
			...(options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
		})
	}

	try {
		return await send(await getAccessToken())
	} catch (e) {
		if (
			e instanceof EsnappedApiError &&
			e.status === 401 &&
			(e.code === "EXPIRED_TOKEN" || e.code === "INVALID_TOKEN")
		) {
			return send(await getAccessToken(true))
		}
		throw e
	}
}
