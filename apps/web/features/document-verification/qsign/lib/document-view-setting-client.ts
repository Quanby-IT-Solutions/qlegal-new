import type { VerifierViewMode, VerifierViewSetting } from "@repo/contracts"

import { env } from "@/env"

import { DocumentAccessError } from "./document-access-client"

function settingUrl(code: string, via?: "enb"): string {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	return `${base}/v1/document-verification/${encodeURIComponent(code.trim())}/view-setting${
		via ? `?via=${via}` : ""
	}`
}

async function readError(response: Response, fallback: string): Promise<DocumentAccessError> {
	let message = fallback
	try {
		const body = (await response.json()) as {
			message?: unknown
			error?: { message?: unknown } | string
		}
		if (body.error && typeof body.error === "object" && typeof body.error.message === "string")
			message = body.error.message
		else if (typeof body.message === "string" && body.message.trim()) message = body.message
	} catch {
		// Non-JSON error body: keep the fallback.
	}
	return new DocumentAccessError(message, response.status, null)
}

/** The principal's "who can view" setting; principal or ENP session only. */
export async function fetchViewSetting(code: string): Promise<VerifierViewSetting> {
	const response = await fetch(settingUrl(code), {
		method: "GET",
		credentials: "include",
		cache: "no-store",
		headers: { Accept: "application/json" },
	})
	if (!response.ok) throw await readError(response, "We could not load this setting.")
	return (await response.json()) as VerifierViewSetting
}

export async function updateViewSetting(
	code: string,
	mode: VerifierViewMode,
	via?: "enb"
): Promise<VerifierViewSetting> {
	const response = await fetch(settingUrl(code, via), {
		method: "PUT",
		credentials: "include",
		cache: "no-store",
		headers: { "Accept": "application/json", "Content-Type": "application/json" },
		body: JSON.stringify({ mode }),
	})
	if (!response.ok) throw await readError(response, "We could not save this setting.")
	return (await response.json()) as VerifierViewSetting
}

const MODE_LABELS: Record<VerifierViewMode, string> = {
	"always": "Always",
	"24h": "24 hours",
	"1w": "1 week",
	"off": "Off",
}

export function viewModeLabel(mode: VerifierViewMode): string {
	return MODE_LABELS[mode]
}

/** "5 h 12 min left", "3 days left", or null once the window is over. */
export function remainingLabel(expiresAt: string | null, now: number = Date.now()): string | null {
	if (!expiresAt) return null
	const ms = Date.parse(expiresAt) - now
	if (!Number.isFinite(ms) || ms <= 0) return null
	const minutes = Math.ceil(ms / 60_000)
	if (minutes < 60) return `${minutes} min left`
	const hours = Math.floor(minutes / 60)
	if (hours < 48) {
		const rest = minutes % 60
		return rest ? `${hours} h ${rest} min left` : `${hours} h left`
	}
	return `${Math.floor(hours / 24)} days left`
}
