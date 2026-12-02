import type { DocumentHashLookupResult, DocumentVerificationResult } from "@repo/contracts"

import { env } from "@/env"

import { DocumentAccessError } from "./document-access-client"

/**
 * How the verifier reached `/verify/document/{code}`; sent as `?via=` for the trail.
 * `upload`: a PDF uploaded on /verify/document matched this code by its SHA-256.
 */
export type VerificationScanChannel = "qr_link" | "manual_entry" | "enb" | "upload"

function viaParam(channel: VerificationScanChannel): string | null {
	if (channel === "enb") return "enb"
	if (channel === "manual_entry") return "entry"
	if (channel === "upload") return "upload"
	return null
}

async function errorMessageOf(response: Response): Promise<string> {
	let message =
		response.status === 429
			? "Too many verification attempts from your network. Wait a few minutes and try again."
			: "We could not reach the verification service. Try again shortly."
	try {
		const body = (await response.json()) as {
			message?: unknown
			error?: { message?: unknown } | string
		}
		if (body.error && typeof body.error === "object" && typeof body.error.message === "string")
			message = body.error.message
		else if (typeof body.message === "string" && body.message.trim()) message = body.message
	} catch {
		// Non-JSON error body: keep the default message.
	}
	return message
}

/**
 * Upload verification (`GET /api/v1/document-verification/by-hash/{sha256}`): only the
 * file's SHA-256 is sent. `matched` carries the QS code to open with `?via=upload` (that
 * page load logs the scan); `legacy_verified` and `not_found` are already logged.
 */
export async function lookupDocumentByHash(sha256: string): Promise<DocumentHashLookupResult> {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const response = await fetch(
		`${base}/v1/document-verification/by-hash/${encodeURIComponent(sha256.trim().toLowerCase())}`,
		{
			method: "GET",
			credentials: "include",
			cache: "no-store",
			headers: { Accept: "application/json" },
		}
	)
	if (!response.ok) {
		throw new DocumentAccessError(await errorMessageOf(response), response.status, null)
	}
	return (await response.json()) as DocumentHashLookupResult
}

/**
 * Tier 1 public verification (`GET /api/v1/document-verification/{code}`): no password,
 * returns VERIFIED + public metadata or `not_found`. Each call is one logged session, so
 * callers should make it once per page load.
 */
export async function fetchPublicVerification(
	code: string,
	channel: VerificationScanChannel
): Promise<DocumentVerificationResult> {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const via = viaParam(channel)
	const url = `${base}/v1/document-verification/${encodeURIComponent(code.trim())}${
		via ? `?via=${via}` : ""
	}`
	const response = await fetch(url, {
		method: "GET",
		credentials: "include",
		cache: "no-store",
		headers: { Accept: "application/json" },
	})
	if (!response.ok) {
		throw new DocumentAccessError(await errorMessageOf(response), response.status, null)
	}
	return (await response.json()) as DocumentVerificationResult
}
