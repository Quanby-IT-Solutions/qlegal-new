import type {
	AdminListProfessionalsInput,
	ProfessionalCertificateStatus,
	ProfessionalDocumentSlot,
	ProfessionalListItem,
} from "@repo/contracts"

/** T-008 design §8: list filters live in the query string with plain values. */
export type ProfessionalFilters = {
	q: string
	role: "enp" | "lawyer" | "applicant" | null
	cert: ProfessionalCertificateStatus | null
	sc: "active" | "blocked" | "unknown" | "never" | null
	expiring: boolean
	missing: boolean
	page: number
}

export const PROFESSIONALS_PAGE_SIZE = 25

const ROLES = ["enp", "lawyer", "applicant"] as const
const CERTS = ["none", "pending", "approved", "rejected", "revoked"] as const
const SCS = ["active", "blocked", "unknown", "never"] as const

function oneOf<T extends string>(values: readonly T[], value: string | null): T | null {
	return value && (values as readonly string[]).includes(value) ? (value as T) : null
}

type ParamsLike = { get(name: string): string | null }

export function parseProfessionalFilters(params: ParamsLike): ProfessionalFilters {
	const page = Number.parseInt(params.get("page") ?? "", 10)
	return {
		q: (params.get("q") ?? "").slice(0, 120),
		role: oneOf(ROLES, params.get("role")),
		cert: oneOf(CERTS, params.get("cert")),
		sc: oneOf(SCS, params.get("sc")),
		expiring: params.get("expiring") === "1",
		missing: params.get("missing") === "1",
		page: Number.isFinite(page) && page > 1 ? page : 1,
	}
}

export function serializeProfessionalFilters(filters: ProfessionalFilters): string {
	const params = new URLSearchParams()
	if (filters.q.trim()) params.set("q", filters.q.trim())
	if (filters.role) params.set("role", filters.role)
	if (filters.cert) params.set("cert", filters.cert)
	if (filters.sc) params.set("sc", filters.sc)
	if (filters.expiring) params.set("expiring", "1")
	if (filters.missing) params.set("missing", "1")
	if (filters.page > 1) params.set("page", String(filters.page))
	return params.toString()
}

export function hasActiveFilters(filters: ProfessionalFilters): boolean {
	return Boolean(
		filters.q.trim() ||
		filters.role ||
		filters.cert ||
		filters.sc ||
		filters.expiring ||
		filters.missing
	)
}

/** Search needs ≥2 characters (design §8); shorter input is ignored, not sent. */
export function toListInput(filters: ProfessionalFilters): AdminListProfessionalsInput {
	const search = filters.q.trim()
	return {
		...(search.length >= 2 ? { search } : {}),
		...(filters.role ? { role: filters.role } : {}),
		...(filters.cert ? { certificateStatus: filters.cert } : {}),
		...(filters.sc ? { scStatus: filters.sc } : {}),
		...(filters.expiring ? { expiringSoon: true } : {}),
		...(filters.missing ? { missingCredential: true } : {}),
		page: filters.page - 1,
		pageSize: PROFESSIONALS_PAGE_SIZE,
	}
}

export const ROLE_FILTER_LABEL = {
	all: "All roles",
	enp: "ENP",
	lawyer: "Lawyer",
	applicant: "Applicant",
} as const
export const CERT_FILTER_LABEL = {
	all: "All statuses",
	none: "No certificate",
	pending: "Pending",
	approved: "Approved",
	rejected: "Rejected",
	revoked: "Revoked",
} as const
export const SC_FILTER_LABEL = {
	all: "All",
	active: "Active",
	blocked: "Blocked",
	unknown: "Unknown",
	never: "Never synced",
} as const

/** Human summary of the active filters for the "No results" copy. */
export function describeFilters(filters: ProfessionalFilters): string {
	const parts: string[] = []
	if (filters.role) parts.push(`role ${ROLE_FILTER_LABEL[filters.role]}`)
	if (filters.cert) parts.push(`certificate ${CERT_FILTER_LABEL[filters.cert]}`)
	if (filters.sc) parts.push(`SC status ${SC_FILTER_LABEL[filters.sc]}`)
	if (filters.expiring) parts.push("expiring ≤30 days")
	if (filters.missing) parts.push("missing credential")
	return parts.length ? parts.join(", ") : "no other filters"
}

export const ROLE_BADGE_VARIANT = {
	enp: "default",
	lawyer: "secondary",
	applicant: "outline",
} as const

export const CERTIFICATE_LABEL: Record<ProfessionalCertificateStatus, string> = {
	none: "No certificate",
	pending: "Pending",
	approved: "Approved",
	rejected: "Rejected",
	revoked: "Revoked",
}

const BLOCKED_SC = new Set(["suspended", "revoked", "expired", "inactive", "blocked", "cancelled"])

/** SC status word, title-cased on the client (design §3.5), with its tone. */
export function scStatusView(status: string | null): {
	label: string
	tone: "active" | "blocked" | "muted"
} {
	if (!status) return { label: "Never synced", tone: "muted" }
	const word = status.trim().toLowerCase()
	const label = word
		.split(/[\s_]+/)
		.filter(Boolean)
		.map(w => w.charAt(0).toUpperCase() + w.slice(1))
		.join(" ")
	if (word === "active") return { label, tone: "active" }
	if (BLOCKED_SC.has(word)) return { label, tone: "blocked" }
	return { label: label || "Unknown", tone: "muted" }
}

const NOTARIZATION_REASON: Record<
	NonNullable<ProfessionalListItem["notarization"]["reason"]>,
	string | null
> = {
	not_enp: null,
	missing_roll: "Roll missing",
	missing_npn: "NPN missing",
	commission_expired: "Commission expired",
	sc_blocked: "SC status",
}

/** "Can't notarize: {reason}" chip for paused ENPs (design §3.7); null otherwise. */
export function cannotNotarizeChip(
	role: ProfessionalListItem["role"],
	notarization: ProfessionalListItem["notarization"],
	scStatus: string | null
): string | null {
	if (role !== "enp" || notarization.available || !notarization.reason) return null
	const reason = NOTARIZATION_REASON[notarization.reason]
	if (!reason) return null
	if (notarization.reason === "sc_blocked") {
		return `Can't notarize: SC status ${scStatusView(scStatus).label}`
	}
	return `Can't notarize: ${reason}`
}

const MANILA = "Asia/Manila"

export function formatManilaDate(value: string | null): string | null {
	if (!value) return null
	const date = new Date(value.length === 10 ? `${value}T00:00:00+08:00` : value)
	if (Number.isNaN(date.getTime())) return null
	return new Intl.DateTimeFormat("en-GB", {
		timeZone: MANILA,
		day: "numeric",
		month: "short",
		year: "numeric",
	}).format(date)
}

export function formatManilaDateTime(value: string | null): string | null {
	if (!value) return null
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return null
	return new Intl.DateTimeFormat("en-GB", {
		timeZone: MANILA,
		day: "numeric",
		month: "short",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
		hour12: true,
	}).format(date)
}

export function formatSyncedShort(value: string | null): string | null {
	if (!value) return null
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return null
	return new Intl.DateTimeFormat("en-GB", {
		timeZone: MANILA,
		day: "numeric",
		month: "short",
		hour: "numeric",
		minute: "2-digit",
		hour12: true,
	}).format(date)
}

export const DOCUMENT_SLOT_LABEL: Record<ProfessionalDocumentSlot, string> = {
	commission_certificate: "Commission certificate",
	ibp_card: "IBP card",
	mcle_card: "MCLE card",
	ptr_receipt: "PTR receipt",
	course_certificate: "Course certificate",
	commission_records: "Commission records",
	application_documents: "Application documents",
}

export const HISTORY_ACTION_LABEL = {
	submitted: "Submitted",
	approved: "Approved",
	rejected: "Rejected",
	revoked: "Revoked",
	reapproved: "Re-approved",
} as const

export function initialsOf(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	const letters = (parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")
	return letters.toUpperCase() || "?"
}
