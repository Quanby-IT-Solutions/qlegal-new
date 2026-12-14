import type {
	DocumentAccessHistory,
	DocumentAccessIntegrity,
	DocumentAccessLookupResult,
	DocumentAccessSummary,
	DocumentAccessUnlockInput,
	DocumentAccessUnlockResult,
	DocumentAccessUsers,
} from "@repo/contracts"

import { env } from "@/env"

/**
 * Thin client for the in-house document access gate (`/api/v1/document-access/{code}`).
 * The unlock token lives in `sessionStorage` per code, so a reload inside its 30 minute
 * window does not ask for the password again, and closing the tab drops it.
 */

export type DocumentAccessChannel = "verify_page" | "enb"

export class DocumentAccessError extends Error {
	constructor(
		message: string,
		readonly status: number,
		readonly code: string | null
	) {
		super(message)
		this.name = "DocumentAccessError"
	}

	/** The token is missing, expired or for another document: show the password screen. */
	get needsPassword(): boolean {
		return (this.status === 401 || this.status === 403) && this.code !== "WRONG_PASSWORD"
	}
}

const TOKEN_KEY_PREFIX = "qlegal:document-access:"

function apiRoot(): string {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	return `${base}/v1/document-access`
}

function codeSegment(code: string): string {
	return encodeURIComponent(code.trim())
}

export function documentAccessUrl(
	code: string,
	path = "",
	params: Record<string, string | undefined> = {}
): string {
	const search = new URLSearchParams()
	for (const [key, value] of Object.entries(params)) {
		if (value) search.set(key, value)
	}
	const query = search.toString()
	return `${apiRoot()}/${codeSegment(code)}${path ? `/${path}` : ""}${query ? `?${query}` : ""}`
}

interface StoredToken {
	token: string
	expiresAt: string
}

function tokenKey(code: string): string {
	return `${TOKEN_KEY_PREFIX}${code
		.trim()
		.toUpperCase()
		.replace(/[^A-Z0-9]/g, "")}`
}

export function readStoredAccessToken(code: string): string | null {
	if (typeof window === "undefined") return null
	try {
		const raw = window.sessionStorage.getItem(tokenKey(code))
		if (!raw) return null
		const parsed = JSON.parse(raw) as Partial<StoredToken>
		if (!parsed.token || !parsed.expiresAt) return null
		// Drop it a little early so a request never races the expiry.
		if (Date.parse(parsed.expiresAt) - Date.now() < 15_000) {
			window.sessionStorage.removeItem(tokenKey(code))
			return null
		}
		return parsed.token
	} catch {
		return null
	}
}

export function storeAccessToken(code: string, result: DocumentAccessUnlockResult): void {
	if (typeof window === "undefined") return
	try {
		const value: StoredToken = { token: result.token, expiresAt: result.expiresAt }
		window.sessionStorage.setItem(tokenKey(code), JSON.stringify(value))
	} catch {
		// Private mode or a full quota: the token still works for this render.
	}
}

export function clearAccessToken(code: string): void {
	if (typeof window === "undefined") return
	try {
		window.sessionStorage.removeItem(tokenKey(code))
	} catch {
		// ignore
	}
}

export async function errorFrom(
	response: Response,
	fallback: string
): Promise<DocumentAccessError> {
	let message = fallback
	let code: string | null = null
	try {
		const body = (await response.json()) as {
			message?: unknown
			error?: { code?: unknown; message?: unknown } | string
		}
		if (typeof body.message === "string" && body.message.trim()) message = body.message
		else if (Array.isArray(body.message) && typeof body.message[0] === "string")
			message = body.message[0]
		if (body.error && typeof body.error === "object") {
			if (typeof body.error.code === "string") code = body.error.code
			if (typeof body.error.message === "string" && body.error.message.trim())
				message = body.error.message
		}
	} catch {
		// Non-JSON error body: keep the fallback.
	}
	if (response.status === 429 && message === fallback) {
		message = "Too many attempts. Wait a few minutes and try again."
	}
	return new DocumentAccessError(message, response.status, code)
}

function authHeaders(token: string | null): HeadersInit {
	return token ? { Authorization: `Bearer ${token}` } : {}
}

async function getJson<T>(url: string, token: string | null, fallback: string): Promise<T> {
	const response = await fetch(url, {
		method: "GET",
		credentials: "include",
		cache: "no-store",
		headers: { Accept: "application/json", ...authHeaders(token) },
	})
	if (!response.ok) throw await errorFrom(response, fallback)
	return (await response.json()) as T
}

export function lookupDocumentAccess(code: string): Promise<DocumentAccessLookupResult> {
	return getJson(
		documentAccessUrl(code),
		null,
		"We could not find a sealed document for this code."
	)
}

export async function unlockDocumentAccess(
	code: string,
	password: string,
	channel: DocumentAccessChannel,
	declared: Omit<DocumentAccessUnlockInput, "password">
): Promise<DocumentAccessUnlockResult> {
	const response = await fetch(documentAccessUrl(code, "unlock", { via: channelParam(channel) }), {
		method: "POST",
		credentials: "include",
		cache: "no-store",
		headers: { "Accept": "application/json", "Content-Type": "application/json" },
		body: JSON.stringify({ ...declared, password } satisfies DocumentAccessUnlockInput),
	})
	if (!response.ok) {
		const error = await errorFrom(response, "That password did not work. Check it and try again.")
		if (response.status === 401) {
			throw new DocumentAccessError(error.message, 401, "WRONG_PASSWORD")
		}
		throw error
	}
	const result = (await response.json()) as DocumentAccessUnlockResult
	storeAccessToken(code, result)
	return result
}

function channelParam(channel: DocumentAccessChannel): string | undefined {
	return channel === "enb" ? "enb" : undefined
}

export function fetchDocumentSummary(
	code: string,
	token: string | null,
	channel: DocumentAccessChannel
): Promise<DocumentAccessSummary> {
	return getJson(
		documentAccessUrl(code, "summary", { via: channelParam(channel) }),
		token,
		"We could not load this document."
	)
}

export function fetchDocumentIntegrity(
	code: string,
	token: string | null
): Promise<DocumentAccessIntegrity> {
	return getJson(documentAccessUrl(code, "integrity"), token, "The integrity check did not finish.")
}

export function fetchDocumentHistory(
	code: string,
	token: string | null
): Promise<DocumentAccessHistory> {
	return getJson(documentAccessUrl(code, "history"), token, "We could not load the history.")
}

export function fetchDocumentUsers(
	code: string,
	token: string | null
): Promise<DocumentAccessUsers> {
	return getJson(documentAccessUrl(code, "users"), token, "We could not load the signers.")
}

async function getBlob(url: string, token: string | null, fallback: string): Promise<Blob> {
	const response = await fetch(url, {
		method: "GET",
		credentials: "include",
		cache: "no-store",
		headers: authHeaders(token),
	})
	if (!response.ok) throw await errorFrom(response, fallback)
	return response.blob()
}

export function fetchDocumentPdf(
	code: string,
	token: string | null,
	channel: DocumentAccessChannel,
	options: { download?: boolean } = {}
): Promise<Blob> {
	return getBlob(
		documentAccessUrl(code, "pdf", {
			via: channelParam(channel),
			download: options.download ? "1" : undefined,
		}),
		token,
		"We could not load the sealed PDF."
	)
}

export function fetchCertificateOfCompletion(
	code: string,
	token: string | null,
	channel: DocumentAccessChannel
): Promise<Blob> {
	return getBlob(
		documentAccessUrl(code, "certificate-of-completion", { via: channelParam(channel) }),
		token,
		"We could not generate the Certificate of Completion."
	)
}

/** Saves a blob under `filename` through a temporary object URL. */
export function saveBlob(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob)
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.download = filename
	anchor.rel = "noopener"
	document.body.appendChild(anchor)
	anchor.click()
	anchor.remove()
	window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

/** SHA-256 hex of a local file, for the "check a copy you have" flow. */
export async function sha256HexOfFile(file: Blob): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer())
	return Array.from(new Uint8Array(digest))
		.map(byte => byte.toString(16).padStart(2, "0"))
		.join("")
}
