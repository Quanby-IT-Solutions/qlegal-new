import type {
	VerificationTrailActivity,
	VerificationTrailExport,
	VerificationTrailPage,
} from "@repo/contracts"

import { env } from "@/env"

import { errorFrom, saveBlob } from "./document-access-client"

/** Filters shared by the trail table, the CSV and the print view. */
export interface VerificationTrailFilters {
	activity?: VerificationTrailActivity
	/** PHT days, `YYYY-MM-DD`, inclusive. */
	from?: string
	to?: string
}

export const TRAIL_ACTIVITY_OPTIONS: Array<{ value: VerificationTrailActivity; label: string }> = [
	{ value: "scan_verified", label: "QR scanned (verified)" },
	{ value: "code_sent", label: "Code sent" },
	{ value: "code_valid", label: "Code valid" },
	{ value: "code_invalid", label: "Code invalid" },
	{ value: "password_valid", label: "Password valid" },
	{ value: "password_invalid", label: "Password invalid" },
	{ value: "access_denied", label: "Access denied" },
	{ value: "view_setting_changed", label: "View setting changed" },
	{ value: "trail_exported", label: "Trail exported" },
]

function search(filters: VerificationTrailFilters, extra: Record<string, string> = {}): string {
	const params = new URLSearchParams()
	if (filters.activity) params.set("activity", filters.activity)
	if (filters.from) params.set("from", filters.from)
	if (filters.to) params.set("to", filters.to)
	for (const [key, value] of Object.entries(extra)) params.set(key, value)
	const text = params.toString()
	return text ? `?${text}` : ""
}

function trailUrl(code: string, path: string, query: string): string {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	return `${base}/v1/document-verification/${encodeURIComponent(code.trim())}/${path}${query}`
}

async function get(url: string, fallback: string): Promise<Response> {
	const response = await fetch(url, { method: "GET", credentials: "include", cache: "no-store" })
	if (!response.ok) throw await errorFrom(response, fallback)
	return response
}

/** One page of the trail; principal or ENP session only. */
export async function fetchVerificationTrail(
	code: string,
	filters: VerificationTrailFilters,
	page: number
): Promise<VerificationTrailPage> {
	const response = await get(
		trailUrl(code, "trail", search(filters, { page: String(page) })),
		"We could not load the verification trail."
	)
	return (await response.json()) as VerificationTrailPage
}

/** ENP only: downloads the CSV (the server logs the export). */
export async function downloadVerificationTrailCsv(
	code: string,
	filters: VerificationTrailFilters
): Promise<void> {
	const response = await get(
		trailUrl(code, "trail/export", search(filters, { format: "csv" })),
		"We could not export the verification trail."
	)
	const disposition = response.headers.get("Content-Disposition") ?? ""
	const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `verification-trail-${code}.csv`
	saveBlob(await response.blob(), name)
}

/** ENP only: the rows for the print view (logged as a print export). */
export async function fetchVerificationTrailExport(
	code: string,
	filters: VerificationTrailFilters
): Promise<VerificationTrailExport> {
	const response = await get(
		trailUrl(code, "trail/export", search(filters, { format: "json" })),
		"We could not prepare the print view."
	)
	return (await response.json()) as VerificationTrailExport
}

/** Same-site page that renders the print-friendly export. */
export function verificationTrailPrintHref(
	code: string,
	filters: VerificationTrailFilters
): string {
	return `/verify/document/${encodeURIComponent(code.trim())}/trail${search(filters)}`
}
