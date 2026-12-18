import type {
	RequestVerifierCodeInput,
	VerifierCodeRequestResult,
	VerifierCodeVerifyResult,
} from "@repo/contracts"

import { env } from "@/env"

import { errorFrom } from "./document-access-client"
import type { VerificationScanChannel } from "./document-verification-client"

/**
 * Tier 2 email one-time code (`/api/v1/document-verification/{code}/view-code`): send,
 * resend and verify. The view token it returns is kept in memory only; it opens the
 * sealed PDF for 30 minutes, and the code itself stays valid for 5 minutes.
 */

function viaParam(channel: VerificationScanChannel): string {
	if (channel === "enb") return "?via=enb"
	// Tier 2 steps after an upload match are labelled like a typed code.
	if (channel === "manual_entry" || channel === "upload") return "?via=entry"
	return ""
}

function url(code: string, path: string, channel: VerificationScanChannel): string {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	return `${base}/v1/document-verification/${encodeURIComponent(code.trim())}/${path}${viaParam(channel)}`
}

async function post<T>(target: string, body: unknown, fallback: string): Promise<T> {
	const response = await fetch(target, {
		method: "POST",
		credentials: "include",
		cache: "no-store",
		headers: { "Accept": "application/json", "Content-Type": "application/json" },
		body: JSON.stringify(body ?? {}),
	})
	if (!response.ok) throw await errorFrom(response, fallback)
	return (await response.json()) as T
}

export function requestVerifierCode(
	code: string,
	input: RequestVerifierCodeInput,
	channel: VerificationScanChannel
): Promise<VerifierCodeRequestResult> {
	return post(url(code, "view-code", channel), input, "We could not send the code. Try again.")
}

export function resendVerifierCode(
	code: string,
	requestId: string,
	channel: VerificationScanChannel
): Promise<VerifierCodeRequestResult> {
	return post(
		url(code, `view-code/${encodeURIComponent(requestId)}/resend`, channel),
		{},
		"We could not resend the code. Try again."
	)
}

export function verifyVerifierCode(
	code: string,
	requestId: string,
	otp: string,
	channel: VerificationScanChannel
): Promise<VerifierCodeVerifyResult> {
	return post(
		url(code, `view-code/${encodeURIComponent(requestId)}/verify`, channel),
		{ code: otp },
		"We could not check the code. Try again."
	)
}
