import { randomUUID } from "node:crypto"

import { withProviderMetrics } from "@/common/metrics/observe-provider-call"
import { env } from "@/config/env.config"

import { EsnappedApiError, parseEsnappedProblem, summarizeEsnappedProblem } from "./esnapped-errors"
import { canonicalizeJson, esnappedTimestamp, signEsnappedRequest } from "./esnapped-signing"

export const ESNAPPED_REQUEST_TIMEOUT_MS = 20_000
/** Refresh the bearer this long before `expires_in` elapses. */
const TOKEN_REFRESH_SKEW_MS = 60_000

/** Per-ENP e-Snapped merchant login (decrypted from `esnapped_accounts`). */
export type EsnappedCredentials = {
	/** Cache key for the bearer token (the `esnapped_accounts.id`, or any stable id). */
	accountId: string
	username: string
	password: string
	hmacSecret: string
}

/** Outbound calls need the API base URL; credentials are per ENP account. */
export function esnappedConfigured(): boolean {
	return Boolean(env.ESNAPPED_API_URL?.trim())
}

/** Feature flag + API URL: quotes are billed through each ENP's e-Snapped account. */
export function esnappedEnabled(): boolean {
	return env.ESNAPPED_ENABLED === "true" && esnappedConfigured()
}

function esnappedBaseUrl(): string {
	const raw = env.ESNAPPED_API_URL?.trim() ?? ""
	if (!raw) throw new Error("ESNAPPED_API_URL is not configured")
	return raw.replace(/\/$/, "")
}

type CachedToken = { token: string; expiresAtMs: number; scope: string | null }
const tokenCache = new Map<string, CachedToken>()
const inflightAuth = new Map<string, Promise<string>>()

export function resetEsnappedTokenCacheForTests(): void {
	tokenCache.clear()
	inflightAuth.clear()
}

/** Drop the cached bearer for an account (e.g. after its credentials change). */
export function forgetEsnappedAccountToken(accountId: string): void {
	tokenCache.delete(accountId)
	inflightAuth.delete(accountId)
}

type AuthResponse = {
	access_token: string
	token_type?: string
	expires_in?: number
	scope?: string
}

async function authenticate(creds: EsnappedCredentials): Promise<string> {
	const body = JSON.stringify({ username: creds.username, password: creds.password })
	const data = await rawRequest<AuthResponse>("POST", "/api/v1/auth", body, {})
	const token = data.body.access_token?.trim()
	if (!token) throw new EsnappedApiError("e-Snapped auth returned no access_token", 502, null, null)
	const ttlMs = Math.max(30, data.body.expires_in ?? 900) * 1000
	tokenCache.set(creds.accountId, {
		token,
		expiresAtMs: Date.now() + ttlMs - TOKEN_REFRESH_SKEW_MS,
		scope: data.body.scope?.trim() || null,
	})
	return token
}

/** Scope string from the last login for this account, if the auth response included one. */
export function esnappedTokenScope(accountId: string): string | null {
	return tokenCache.get(accountId)?.scope ?? null
}

/** Fresh `POST /api/v1/auth` for these credentials (checks username + password only). */
export function authenticateEsnapped(creds: EsnappedCredentials): Promise<string> {
	return getAccessToken(creds, true)
}

async function getAccessToken(creds: EsnappedCredentials, forceRefresh = false): Promise<string> {
	const cached = tokenCache.get(creds.accountId)
	if (!forceRefresh && cached && cached.expiresAtMs > Date.now()) {
		return cached.token
	}
	let pending = inflightAuth.get(creds.accountId)
	if (!pending) {
		pending = authenticate(creds).finally(() => {
			inflightAuth.delete(creds.accountId)
		})
		inflightAuth.set(creds.accountId, pending)
	}
	return pending
}

export type EsnappedHttpResult<T> = {
	status: number
	body: T
	contentType: string | null
}

async function rawRequest<T>(
	method: string,
	path: string,
	body: string,
	headers: Record<string, string>
): Promise<EsnappedHttpResult<T>> {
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
		const contentType = response.headers.get("content-type")
		if (!response.ok) {
			const problem = parseEsnappedProblem(text)
			throw new EsnappedApiError(
				`e-Snapped ${method} ${path} failed (${response.status}): ${summarizeEsnappedProblem(text)}`,
				response.status,
				problem?.code ?? null,
				problem?.traceId ?? null,
				contentType,
				problem
			)
		}
		const parsed = text.trim() ? (JSON.parse(text) as T) : ({} as T)
		return { status: response.status, body: parsed, contentType }
	})
}

/**
 * Signed, authenticated request. JSON bodies are sent in canonical form so the bytes
 * signed are exactly the bytes sent. Retries once with a fresh token on 401 token errors.
 */
export type EsnappedRequestOptions = {
	body?: unknown
	idempotencyKey?: string
	/** Drop security headers. Used by the UAT script to confirm the API rejects them. */
	omit?: Array<"authorization" | "timestamp" | "signature">
}

export async function esnappedRequestDetailed<T>(
	creds: EsnappedCredentials,
	method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
	path: string,
	options: EsnappedRequestOptions = {}
): Promise<EsnappedHttpResult<T>> {
	const body = options.body === undefined ? "" : canonicalizeJson(options.body)
	const secret = creds.hmacSecret
	const omit = new Set(options.omit ?? [])

	const send = async (token: string | null) => {
		const timestamp = esnappedTimestamp()
		const headers: Record<string, string> = { "X-Correlation-ID": randomUUID() }
		if (!omit.has("authorization") && token) headers.Authorization = `Bearer ${token}`
		if (!omit.has("timestamp")) headers["X-Timestamp"] = timestamp
		if (!omit.has("signature")) {
			headers["X-Signature"] = signEsnappedRequest({ method, path, body, timestamp, secret })
		}
		if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey
		return rawRequest<T>(method, path, body, headers)
	}

	const token = omit.has("authorization") ? null : await getAccessToken(creds)
	try {
		return await send(token)
	} catch (e) {
		if (
			token &&
			e instanceof EsnappedApiError &&
			e.status === 401 &&
			(e.code === "EXPIRED_TOKEN" || e.code === "INVALID_TOKEN")
		) {
			return send(await getAccessToken(creds, true))
		}
		throw e
	}
}

export async function esnappedRequest<T>(
	creds: EsnappedCredentials,
	method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
	path: string,
	options: EsnappedRequestOptions = {}
): Promise<T> {
	const result = await esnappedRequestDetailed<T>(creds, method, path, options)
	return result.body
}
