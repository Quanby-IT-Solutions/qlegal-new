import type { Request } from "express"

import { documentAccessRequestFacts } from "@/modules/v1/qsign-document-access/lib/document-access-request"

export type SigningCaptureSource = "session_location_verify" | "edge_headers"

/**
 * Minimized who-and-where facts written onto `field_signed` / `completed`
 * audit rows (QUA-707). Data Privacy Act (RA 10173) minimization: only the IP
 * and coarse location the Certificate of Completion prints — never raw
 * headers, user-agent, provider dumps, accuracy, or coordinates. Absent facts
 * are omitted, not written as placeholders.
 */
export type SigningCapture = {
	clientIp?: string
	location?: string
	locationSource?: SigningCaptureSource
}

/**
 * The earlier lobby check's address, from an *allowed* `session_location_verify`
 * payload. A refused check never becomes a signing location.
 */
export function sessionCheckPlace(payload: unknown): string | undefined {
	if (!payload || typeof payload !== "object" || Array.isArray(payload)) return undefined
	const record = payload as { allowed?: boolean; details?: { formattedAddress?: unknown } }
	if (record.allowed !== true) return undefined
	const address =
		typeof record.details?.formattedAddress === "string"
			? record.details.formattedAddress.trim()
			: ""
	return address || undefined
}

/**
 * Build the minimized capture for one sign / complete request.
 *
 * `clientIp` comes from `getClientIp` (via `documentAccessRequestFacts`): the
 * last `X-Forwarded-For` hop, the one the trusted edge observed — a forged
 * leftmost entry never wins. `"unknown"` is treated as absent. The location
 * prefers the session check's address, then the coarse city / region /
 * country the edge already stamped on the request. No GPS prompt and no
 * third-party geo-IP lookup.
 */
export function signingCapture(
	request: Request | undefined,
	sessionPlace: string | undefined
): SigningCapture {
	const facts = request
		? documentAccessRequestFacts(request)
		: { ipAddress: null, country: null, region: null, city: null }
	const capture: SigningCapture = {}
	if (facts.ipAddress) capture.clientIp = facts.ipAddress
	if (sessionPlace) {
		capture.location = sessionPlace
		capture.locationSource = "session_location_verify"
		return capture
	}
	const edge = [facts.city, facts.region, facts.country]
		.filter((part): part is string => Boolean(part))
		.join(", ")
	if (edge) {
		capture.location = edge
		capture.locationSource = "edge_headers"
	}
	return capture
}
