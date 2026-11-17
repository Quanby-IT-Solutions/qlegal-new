/**
 * T-008 §3.7 (Rev 2 F4): two separate questions, two separate functions. Never derive one from
 * the other.
 *
 * - Label ("what is this person?"): ENP ⇔ approved commission certificate. Nothing else.
 * - Capability ("can they notarize right now?"): display mirror of the server guard
 *   (`assertEnpCommissionAllowsNotarialActs`) and the directory SQL. The guard stays
 *   authoritative.
 */
export type CommissionCertificateStatus = "none" | "pending" | "approved" | "rejected" | "revoked"

export type EnpSignals = {
	hasEnpProfile: boolean
	commissionCertificateStatus: CommissionCertificateStatus | null | undefined
	courseCompletedAt: Date | string | null | undefined
	lawyerVerificationStatus?: "none" | "pending" | "approved" | "rejected" | null
	rollNumber?: string | null
	npnCommissionNo?: string | null
	commissionValidUntil?: Date | string | null
	scCommissionStatus?: string | null
}

export type AccountRole = "enp" | "lawyer" | "client"

export type NotarizationPausedReason =
	| "not_enp"
	| "missing_roll"
	| "missing_npn"
	| "commission_expired"
	| "sc_blocked"

export type NotarizationEligibility =
	| { available: true; reason: null }
	| { available: false; reason: NotarizationPausedReason }

/** THE ENP predicate (owner source of truth). */
export function isApprovedEnp(
	s: Pick<EnpSignals, "hasEnpProfile" | "commissionCertificateStatus">
): boolean {
	return s.hasEnpProfile && s.commissionCertificateStatus === "approved"
}

/** Non-staff account role, used for every label. */
export function resolveAccountRole(s: EnpSignals): AccountRole {
	if (!s.hasEnpProfile) return "client"
	if (isApprovedEnp(s)) return "enp"
	if (s.courseCompletedAt || s.lawyerVerificationStatus === "approved") return "lawyer"
	return "client"
}

/** SC statuses that pause notarization (same list as the guard and directory SQL). */
export const SC_BLOCKED_STATUSES: ReadonlySet<string> = new Set([
	"inactive",
	"cancelled",
	"canceled",
	"revoked",
	"disqualified",
	"suspended",
	"unknown",
])

function hasValue(v: string | null | undefined): boolean {
	return String(v ?? "").trim().length > 0
}

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000

/** End of the given calendar day in Asia/Manila (UTC+8, no DST), as an instant. */
export function endOfManilaDay(value: Date | string): Date | null {
	const d = value instanceof Date ? value : new Date(value)
	if (Number.isNaN(d.getTime())) return null
	// Date-only strings ("2026-11-17") are the Manila calendar day itself.
	if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
		const [y, m, day] = value.split("-").map(Number) as [number, number, number]
		return new Date(Date.UTC(y, m - 1, day, 23, 59, 59, 999) - MANILA_OFFSET_MS)
	}
	const manila = new Date(d.getTime() + MANILA_OFFSET_MS)
	return new Date(
		Date.UTC(manila.getUTCFullYear(), manila.getUTCMonth(), manila.getUTCDate(), 23, 59, 59, 999) -
			MANILA_OFFSET_MS
	)
}

/** Display mirror of the notarization guard (T-005 Rev 4 directory rule). */
export function evaluateNotarizationEligibility(
	s: EnpSignals,
	now: Date = new Date()
): NotarizationEligibility {
	if (!isApprovedEnp(s)) return { available: false, reason: "not_enp" }
	if (!hasValue(s.rollNumber)) return { available: false, reason: "missing_roll" }
	if (!hasValue(s.npnCommissionNo)) return { available: false, reason: "missing_npn" }
	const sc = String(s.scCommissionStatus ?? "")
		.trim()
		.toLowerCase()
	if (SC_BLOCKED_STATUSES.has(sc)) return { available: false, reason: "sc_blocked" }
	const raw = s.commissionValidUntil
	const end = raw === null || raw === undefined || raw === "" ? null : endOfManilaDay(raw)
	if (!end || end.getTime() < now.getTime()) {
		return { available: false, reason: "commission_expired" }
	}
	return { available: true, reason: null }
}

/** ENP portal gating: has an ENP profile but can't notarize right now (consultations only). */
export function isConsultationOnly(profile: {
	hasEnpProfile?: boolean
	notarization?: { available: boolean } | null
}): boolean {
	return Boolean(profile.hasEnpProfile) && !profile.notarization?.available
}
