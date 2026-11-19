import {
	endOfManilaDay,
	evaluateNotarizationEligibility,
	isApprovedEnp,
	type ProfessionalCertificateStatus,
	type ProfessionalRole,
	type ProfessionalValidity,
} from "@repo/contracts"

/**
 * T-008 §3.5 (Rev 2): pure classification for the professionals dossier. ENP = approved
 * certificate (`isApprovedEnp`); Applicant = not ENP and certificate pending or rejected;
 * Lawyer = everyone else with an ENP profile (including revoked).
 */
export function professionalRole(
	certificateStatus: ProfessionalCertificateStatus
): ProfessionalRole {
	if (isApprovedEnp({ hasEnpProfile: true, commissionCertificateStatus: certificateStatus })) {
		return "enp"
	}
	return certificateStatus === "pending" || certificateStatus === "rejected"
		? "applicant"
		: "lawyer"
}

export const PROFESSIONAL_ROLE_LABEL: Record<ProfessionalRole, string> = {
	enp: "ENP",
	lawyer: "Lawyer",
	applicant: "Applicant",
}

const DAY_MS = 86_400_000
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000
export const EXPIRING_WINDOW_DAYS = 30

function manilaDayIndex(at: Date): number {
	return Math.floor((at.getTime() + MANILA_OFFSET_MS) / DAY_MS)
}

/** Commission validity in Asia/Manila: expired after the end of that day; ≤30 days is expiring. */
export function commissionValidity(
	validUntil: Date | string | null | undefined,
	now: Date = new Date()
): { validity: ProfessionalValidity; daysLeft: number | null } {
	if (!validUntil) return { validity: "none", daysLeft: null }
	const end = endOfManilaDay(validUntil)
	if (!end) return { validity: "none", daysLeft: null }
	if (end.getTime() < now.getTime()) return { validity: "expired", daysLeft: null }
	const daysLeft = manilaDayIndex(end) - manilaDayIndex(now)
	return { validity: daysLeft <= EXPIRING_WINDOW_DAYS ? "expiring" : "ok", daysLeft }
}

export type CredentialFields = {
	rollNo: string | null
	npnCommissionNo: string | null
	ptrNo: string | null
	ibpNo: string | null
	mcleNo: string | null
	mcleStatus: string | null
	ulasCompliance: string | null
}

function filled(v: string | null | undefined): boolean {
	return String(v ?? "").trim().length > 0
}

/** Six credentials; MCLE counts when there's a number or the "newly admitted" status. */
export function credentialCompleteness(p: CredentialFields) {
	const checks: ["Roll" | "NPN" | "PTR" | "IBP" | "MCLE" | "ULAS", boolean][] = [
		["Roll", filled(p.rollNo)],
		["NPN", filled(p.npnCommissionNo)],
		["PTR", filled(p.ptrNo)],
		["IBP", filled(p.ibpNo)],
		["MCLE", filled(p.mcleNo) || p.mcleStatus === "newly_admitted"],
		["ULAS", filled(p.ulasCompliance)],
	]
	const missing = checks.filter(([, ok]) => !ok).map(([name]) => name)
	return { present: 6 - missing.length, total: 6 as const, missing }
}

/** A search value that looks like a Roll or NPN number is an exact match on the normalised number. */
export function normaliseCredentialNumber(value: string): string {
	return value.toLowerCase().replace(/[^a-z0-9]/g, "")
}
export function looksLikeCredentialNumber(value: string): boolean {
	const v = value.trim()
	return /^\d[\d\s-]*$/.test(v) || /^npn[\s-]*\w/i.test(v) || /^\d{2,4}-\d+/.test(v)
}

export function notarizationFor(p: {
	certificateStatus: ProfessionalCertificateStatus
	rollNo: string | null
	npnCommissionNo: string | null
	commissionValidUntil: Date | null
	scCommissionStatus: string | null
}) {
	return evaluateNotarizationEligibility({
		hasEnpProfile: true,
		commissionCertificateStatus: p.certificateStatus,
		courseCompletedAt: null,
		rollNumber: p.rollNo,
		npnCommissionNo: p.npnCommissionNo,
		commissionValidUntil: p.commissionValidUntil,
		scCommissionStatus: p.scCommissionStatus,
	})
}

const EXT_BY_MIME: Record<string, string> = {
	"application/pdf": "pdf",
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
	"image/heic": "heic",
	"video/mp4": "mp4",
	"video/webm": "webm",
}

export const DOCUMENT_SLOT_FILE_LABEL = {
	commission_certificate: "Commission-certificate",
	ibp_card: "IBP-card",
	mcle_card: "MCLE-card",
	ptr_receipt: "PTR-receipt",
	course_certificate: "Course-certificate",
	commission_records: "Commission-record",
	application_documents: "Application-document",
} as const

/** Safe display/download name: no user-supplied text, ASCII only. */
export function safeDocumentFileName(
	slot: keyof typeof DOCUMENT_SLOT_FILE_LABEL,
	index: number,
	mime: string,
	detail?: string | null
): string {
	const ext = EXT_BY_MIME[mime.toLowerCase()] ?? null
	const tag = detail ? `-${detail.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}` : ""
	const n = index > 0 && !detail ? `-${index + 1}` : ""
	return `${DOCUMENT_SLOT_FILE_LABEL[slot]}${tag}${n}${ext ? `.${ext}` : ""}`
}

/** Types a browser renders without running script; only these are ever served inline. */
const INLINE_SAFE_DOCUMENT_MIME: ReadonlySet<string> = new Set([
	"application/pdf",
	"image/png",
	"image/jpeg",
	"image/gif",
	"image/webp",
])

/**
 * T-008 review: response headers baked into a dossier document's signed link. Anything that is
 * not a known-safe type (HTML, SVG, XML, unknown) is served as an `attachment` with a neutral
 * `application/octet-stream` type, so a stored file can never run script on the storage origin.
 */
export function documentResponseHeaders(args: {
	mime: string | null | undefined
	fileName: string
	disposition: "inline" | "attachment"
}): { responseContentType: string; responseContentDisposition: string } {
	const mime = (args.mime ?? "").split(";")[0]!.trim().toLowerCase()
	const inlineSafe = INLINE_SAFE_DOCUMENT_MIME.has(mime)
	const disposition = args.disposition === "inline" && inlineSafe ? "inline" : "attachment"
	const asciiName = args.fileName.replace(/[^\x20-\x7e]|["\\]/g, "_")
	return {
		responseContentType: inlineSafe ? mime : "application/octet-stream",
		responseContentDisposition: `${disposition}; filename="${asciiName}"`,
	}
}
