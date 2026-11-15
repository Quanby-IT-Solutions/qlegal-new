import type { VerificationTrailActivity, VerificationTrailEntry } from "@repo/contracts"

import { summarizeUserAgent } from "./user-agent-summary"

/** `audit_events.event_type` for an ENP export of a document's verification trail. */
export const TRAIL_EXPORTED_EVENT = "qsign_verification_trail_exported"

const ACTIVITY_LABELS: Record<VerificationTrailActivity, string> = {
	scan_verified: "QR scanned",
	code_sent: "Code sent",
	code_valid: "Code entered",
	code_invalid: "Code entered",
	access_denied: "Access denied",
	password_valid: "Password entered",
	password_invalid: "Password entered",
	view_setting_changed: "View setting changed",
	trail_exported: "Trail exported",
}

const CHANNEL_LABELS: Record<string, string> = {
	qr_link: "QR / link",
	manual_entry: "Typed code",
	enb: "Notarial book",
	dashboard: "Dashboard",
	verify_page: "Verify page",
}

/** Trail label (activity and channel) for a scan that came from a PDF upload. */
const UPLOAD_LABEL = "PDF upload"

const VIEW_MODE_LABELS: Record<string, string> = {
	"always": "Always",
	"24h": "24 hours",
	"1w": "1 week",
	"off": "Off",
}

const VERIFIER_TYPE_LABELS: Record<string, string> = {
	private_individual: "Private individual",
	company: "Private company / organization",
	government_agency: "Government agency",
}

function str(value: unknown): string | null {
	return typeof value === "string" && value.trim() ? value : null
}

function num(value: unknown): number | null {
	return typeof value === "number" && Number.isFinite(value) ? value : null
}

function location(parts: Array<string | null>): string | null {
	const text = parts.filter(Boolean).join(", ")
	return text || null
}

function resultOf(event: string, meta: Record<string, unknown> | null): string {
	const m = meta ?? {}
	switch (event) {
		case "scan_verified":
			return m["result"] === "voided" ? "Voided entry (shown as VOIDED)" : "Verified"
		case "code_sent": {
			const count = num(m["sendCount"])
			return m["resend"] ? `Resent${count ? ` (send ${count})` : ""}` : "Sent"
		}
		case "code_valid":
		case "password_valid":
			return "Valid, document opened"
		case "password_invalid":
			return "Invalid password"
		case "code_invalid": {
			const reason = str(m["reason"])
			if (reason === "expired") return "Invalid: code expired"
			if (reason === "too_many_attempts") return "Invalid: too many attempts"
			const left = num(m["attemptsLeft"])
			return left === null
				? "Invalid code"
				: `Invalid code (${left} ${left === 1 ? "try" : "tries"} left)`
		}
		case "access_denied": {
			const mode = str(m["mode"])
			const step = str(m["step"])
			const why = mode === "off" ? "viewing turned off" : "viewing window ended"
			return `Denied: ${why}${step ? ` (at ${step})` : ""}`
		}
		case "view_setting_changed": {
			const from = VIEW_MODE_LABELS[str(m["from"]) ?? ""] ?? str(m["from"]) ?? "?"
			const to = VIEW_MODE_LABELS[str(m["to"]) ?? ""] ?? str(m["to"]) ?? "?"
			return `${from} → ${to}`
		}
		default:
			return ""
	}
}

/** A `qsign_verification_events` row (scan / Tier 2 step) as a trail entry. */
export function trailEntryFromVerificationEvent(row: {
	id: string
	event: string
	sessionId: string
	channel: string
	verifierType: string | null
	verifierName: string | null
	verifierEmail: string | null
	ipAddress: string | null
	deviceType: string | null
	browser: string | null
	os: string | null
	country: string | null
	region: string | null
	city: string | null
	metadata: Record<string, unknown> | null
	createdAt: Date
}): VerificationTrailEntry {
	const activity = row.event as VerificationTrailActivity
	// Uploads are logged as `manual_entry` with `metadata.method = "upload"` (no migration).
	const upload = row.metadata?.["method"] === "upload"
	const voided = row.event === "scan_verified" && row.metadata?.["result"] === "voided"
	const scanLabel = upload ? UPLOAD_LABEL : ACTIVITY_LABELS.scan_verified
	// The "Verify Your Identity" declaration (organization / agency, confirmation time).
	const identity =
		row.metadata?.["identity"] && typeof row.metadata["identity"] === "object"
			? (row.metadata["identity"] as Record<string, unknown>)
			: null
	return {
		id: `v:${row.id}`,
		at: row.createdAt.toISOString(),
		activity,
		activityLabel:
			row.event === "scan_verified"
				? `${scanLabel}${voided ? " (voided)" : ""}`
				: (ACTIVITY_LABELS[activity] ?? row.event),
		result: resultOf(row.event, row.metadata),
		verificationSessionId: row.sessionId,
		channel: upload ? UPLOAD_LABEL : (CHANNEL_LABELS[row.channel] ?? row.channel),
		verifierType: row.verifierType
			? (VERIFIER_TYPE_LABELS[row.verifierType] ?? row.verifierType)
			: null,
		verifierName: row.verifierName,
		verifierEmail: row.verifierEmail,
		verifierOrganization: str(identity?.["organizationName"]),
		identityConfirmedAt: str(identity?.["confirmedAt"]),
		actor: null,
		ipAddress: row.ipAddress,
		deviceType: row.deviceType,
		browser: row.browser,
		os: row.os,
		location: location([row.city, row.region, row.country]),
	}
}

/** A `view_setting_changed` access-log row as a trail entry. */
export function trailEntryFromSettingChange(row: {
	id: string
	channel: string
	actorRole: string
	actorName: string | null
	actorEmail: string | null
	ipAddress: string | null
	userAgent: string | null
	country: string | null
	region: string | null
	city: string | null
	metadata: Record<string, unknown> | null
	createdAt: Date
}): VerificationTrailEntry {
	const agent = summarizeUserAgent(row.userAgent)
	const who = row.actorName?.trim() || row.actorEmail?.trim() || "Unknown user"
	return {
		id: `a:${row.id}`,
		at: row.createdAt.toISOString(),
		activity: "view_setting_changed",
		activityLabel: ACTIVITY_LABELS.view_setting_changed,
		result: resultOf("view_setting_changed", row.metadata),
		verificationSessionId: null,
		channel: CHANNEL_LABELS[row.channel] ?? row.channel,
		verifierType: null,
		verifierName: null,
		verifierEmail: null,
		verifierOrganization: null,
		identityConfirmedAt: null,
		actor: `${who} (${row.actorRole === "enp" ? "ENP" : row.actorRole})`,
		ipAddress: row.ipAddress,
		deviceType: agent.deviceType,
		browser: agent.browser,
		os: agent.os,
		location: location([row.city, row.region, row.country]),
	}
}

/** An ENP export (`audit_events`) as a trail entry. */
export function trailEntryFromExport(row: {
	id: string
	payload: unknown
	occurredAt: Date
	actorName: string | null
	actorEmail: string | null
}): VerificationTrailEntry {
	const payload = (row.payload && typeof row.payload === "object" ? row.payload : {}) as Record<
		string,
		unknown
	>
	const format = str(payload["format"]) === "print" ? "Print view" : "CSV"
	const count = num(payload["entryCount"])
	const who = row.actorName?.trim() || row.actorEmail?.trim() || "Unknown user"
	return {
		id: `e:${row.id}`,
		at: row.occurredAt.toISOString(),
		activity: "trail_exported",
		activityLabel: ACTIVITY_LABELS.trail_exported,
		result: `${format}${count === null ? "" : `, ${count} ${count === 1 ? "entry" : "entries"}`}`,
		verificationSessionId: null,
		channel: null,
		verifierType: null,
		verifierName: null,
		verifierEmail: null,
		verifierOrganization: null,
		identityConfirmedAt: null,
		actor: `${who} (ENP)`,
		ipAddress: str(payload["ipAddress"]),
		deviceType: str(payload["deviceType"]),
		browser: str(payload["browser"]),
		os: str(payload["os"]),
		location: str(payload["location"]),
	}
}

const PHT = new Intl.DateTimeFormat("en-US", {
	timeZone: "Asia/Manila",
	year: "numeric",
	month: "short",
	day: "numeric",
	hour: "numeric",
	minute: "2-digit",
	second: "2-digit",
})

/** `Nov 15, 2026, 7:40:12 PM PHT`. */
export function formatTrailTimePht(iso: string | Date): string {
	return `${PHT.format(typeof iso === "string" ? new Date(iso) : iso)} PHT`
}

/** One CSV field: quoted, and neutralised against spreadsheet formula injection. */
export function csvField(value: string | number | null | undefined): string {
	let text = value === null || value === undefined ? "" : String(value)
	if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
	return `"${text.replace(/"/g, '""')}"`
}
