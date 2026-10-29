/** Parsed snapshot from `GET /api/v2/projects/{uuid}?user_type=ENTERPRISE_API` (registry populate on meeting end). */

export type DoconchainSignerSnapshot = {
	/** DocOnChain signer id, required to change Signer → Viewer. */
	id: string | null
	email: string
	firstName: string
	lastName: string
	status: string
	signedAt: Date | null
	sequence: number
	role: string
	/** DocOnChain `Viewer` participants never sign and must not gate completion. */
	isViewer?: boolean
	/** DocOnChain signer signature image URL (S3), when the signer has signed. */
	signatureUrl: string | null
	signatureSource: string | null
}

export type DoconchainProjectDetailsSnapshot = {
	projectStatus: string | null
	completedAt: Date | null
	signers: DoconchainSignerSnapshot[]
}

function pickId(record: Record<string, unknown>, keys: string[]): string | null {
	for (const key of keys) {
		const value = record[key]
		if (typeof value === "string" && value.trim()) return value.trim()
		if (typeof value === "number" && Number.isFinite(value)) return String(value)
	}
	return null
}

/**
 * Pre-signed parties must be DocOnChain Viewers. An email already on the project is not enough:
 * Create Project and earlier signer registration often enroll them as Signers, and a later
 * Viewer add is a no-op (409 / "already exists").
 */
export function doconchainGuestRoleAction(
	existing: { isViewer?: boolean } | null | undefined,
	signerRole: "Signer" | "Viewer"
): "add" | "keep" | "replace" {
	if (!existing) return "add"
	const isViewer = existing.isViewer === true
	if (signerRole === "Viewer") return isViewer ? "keep" : "replace"
	return isViewer ? "replace" : "keep"
}

function pickString(record: Record<string, unknown>, keys: string[]): string | null {
	for (const key of keys) {
		const value = record[key]
		if (typeof value === "string" && value.trim()) return value.trim()
	}
	return null
}

function parseDcTimestamp(value: unknown): Date | null {
	if (value === null || value === undefined) return null
	if (value instanceof Date && !Number.isNaN(value.getTime())) return value
	if (typeof value === "string" || typeof value === "number") {
		const d = new Date(value)
		return Number.isNaN(d.getTime()) ? null : d
	}
	return null
}

function resolveSignersArray(record: Record<string, unknown>): unknown {
	if (Array.isArray(record.signers)) return record.signers

	const nested =
		record.data && typeof record.data === "object" && !Array.isArray(record.data)
			? (record.data as Record<string, unknown>)
			: null
	if (nested && Array.isArray(nested.signers)) return nested.signers

	const raw = record.raw
	if (raw && typeof raw === "object" && !Array.isArray(raw)) {
		const rawData = (raw as Record<string, unknown>).data
		if (rawData && typeof rawData === "object" && !Array.isArray(rawData)) {
			const inner = (rawData as Record<string, unknown>).signers
			if (Array.isArray(inner)) return inner
		}
	}

	return null
}

function extractProjectDataRecord(parsed: unknown): Record<string, unknown> | null {
	if (!parsed || typeof parsed !== "object") return null
	const envelope = parsed as { data?: unknown }
	const data = envelope.data
	if (data && typeof data === "object" && !Array.isArray(data)) {
		return data as Record<string, unknown>
	}
	if (Array.isArray(data) && data[0] && typeof data[0] === "object" && !Array.isArray(data[0])) {
		return data[0] as Record<string, unknown>
	}
	if (!Array.isArray(parsed)) return parsed as Record<string, unknown>
	return null
}

function normalizeDoconchainSigners(raw: unknown): DoconchainSignerSnapshot[] {
	if (!Array.isArray(raw)) return []
	const out: DoconchainSignerSnapshot[] = []
	for (let i = 0; i < raw.length; i++) {
		const item = raw[i]
		if (!item || typeof item !== "object" || Array.isArray(item)) continue
		const row = item as Record<string, unknown>
		const email = pickString(row, ["email", "signer_email", "signerEmail"])
		if (!email) continue
		const sequenceRaw = row.sequence ?? row.signing_order ?? row.signingOrder
		const sequence =
			typeof sequenceRaw === "number" && Number.isFinite(sequenceRaw) ? sequenceRaw : i + 1
		out.push({
			id: pickId(row, ["id", "uuid", "signer_id", "signer_uuid", "signerId", "signerUuid"]),
			email,
			firstName: pickString(row, ["first_name", "firstName"]) ?? "",
			lastName: pickString(row, ["last_name", "lastName"]) ?? "",
			status: pickString(row, ["status", "signer_status", "signerStatus"]) ?? "",
			signedAt: parseDcTimestamp(row.signed_at ?? row.signedAt),
			sequence,
			role:
				pickString(row, ["role", "signer_role", "signerRole", "signer_type", "signerType"]) ?? "",
			isViewer: ["role", "signer_role", "signerRole"].some(key => {
				const value = row[key]
				return typeof value === "string" && value.trim().toLowerCase() === "viewer"
			}),
			signatureUrl: pickString(row, ["signature", "signature_url", "signatureUrl"]),
			signatureSource: pickString(row, [
				"signature_source",
				"signatureSource",
				"signature_type",
				"signatureType",
			]),
		})
	}
	return out
}

export function parseDoconchainProjectDetailsBody(
	parsed: unknown
): DoconchainProjectDetailsSnapshot | null {
	const record = extractProjectDataRecord(parsed)
	if (!record) return null

	const signers = normalizeDoconchainSigners(resolveSignersArray(record))
	const nested =
		record.data && typeof record.data === "object" && !Array.isArray(record.data)
			? (record.data as Record<string, unknown>)
			: null

	return {
		projectStatus:
			pickString(record, [
				"project_status",
				"projectStatus",
				"status",
				"workflow_status",
				"workflowStatus",
			]) ?? (nested ? pickString(nested, ["project_status", "projectStatus", "status"]) : null),
		completedAt: parseDcTimestamp(
			record.completed_at ?? record.completedAt ?? nested?.completed_at ?? nested?.completedAt
		),
		signers,
	}
}

/** Normalize DocOnChain project/workflow status for comparisons. */
export function normalizeDoconchainProjectStatus(status: string | null | undefined): string {
	return (status ?? "").trim().toUpperCase().replace(/\s+/g, "_")
}

/**
 * True while DocOnChain still treats the project as an unsent draft.
 * `/link/generate` then returns: "Project is not yet available for signing."
 * Matches legacy quanby DRAFT/CREATED/empty gating before minting sign links.
 */
export function isDoconchainProjectStillDraft(status: string | null | undefined): boolean {
	const s = normalizeDoconchainProjectStatus(status)
	return !s || s === "DRAFT" || s === "CREATED" || s === "NEW" || s === "EDITING"
}

/** Match legacy populate rules: COMPLETED status, completed_at, or all signers have signed_at (staging). */
export function isDoconchainProjectCompleted(details: DoconchainProjectDetailsSnapshot): boolean {
	if (isDoconchainProjectDeclined(details.projectStatus)) return false
	if (details.signers.some(s => isDoconchainSignerDeclined(s.status))) return false
	const status = normalizeDoconchainProjectStatus(details.projectStatus)
	if (status === "COMPLETED" || status === "COMPLETE") return true
	if (details.completedAt) return true
	const signingParticipants = details.signers.filter(s => !s.isViewer)
	if (signingParticipants.length > 0 && signingParticipants.every(s => s.signedAt !== null)) {
		return true
	}
	return false
}

const DOCONCHAIN_DECLINED_STATUSES = new Set([
	"DECLINED",
	"DECLINE",
	"REJECTED",
	"REJECT",
	"VOID",
	"VOIDED",
	"CANCELLED",
	"CANCELED",
	"ABANDONED",
])

/** True when DocOnChain reports the envelope was declined/voided by a recipient. */
export function isDoconchainProjectDeclined(status: string | null | undefined): boolean {
	return DOCONCHAIN_DECLINED_STATUSES.has(normalizeDoconchainProjectStatus(status))
}

/** True when an individual DocOnChain signer declined instead of finishing. */
export function isDoconchainSignerDeclined(status: string | null | undefined): boolean {
	return DOCONCHAIN_DECLINED_STATUSES.has(normalizeDoconchainProjectStatus(status))
}

/** True when the envelope or any signer is declined/voided. */
export function isDoconchainEnvelopeDeclined(
	details: Pick<DoconchainProjectDetailsSnapshot, "projectStatus" | "signers">
): boolean {
	return (
		isDoconchainProjectDeclined(details.projectStatus) ||
		details.signers.some(s => isDoconchainSignerDeclined(s.status))
	)
}

/**
 * Whether a DocOnChain signer finished signing. `signed_at` alone is not enough when the
 * signer or project was later declined (DC can keep the drawn signature timestamp).
 */
export function isDoconchainSignerFinished(signer: {
	signedAt: Date | null
	status?: string | null
}): boolean {
	if (isDoconchainSignerDeclined(signer.status)) return false
	const status = normalizeDoconchainProjectStatus(signer.status)
	if (status === "SIGNED" || status === "COMPLETE" || status === "COMPLETED" || status === "DONE") {
		return true
	}
	if (!signer.signedAt || !status || DOCONCHAIN_SIGNER_UNFINISHED_STATUS.test(status)) return false
	return true
}

/** DC sends e.g. `AWAITING SIGNATURE` with a `signed_at` from a drawn-but-unsubmitted signature. */
const DOCONCHAIN_SIGNER_UNFINISHED_STATUS =
	/AWAIT|PENDING|WAIT|TO_SIGN|UNSIGNED|NOT_SIGNED|IN_PROGRESS|VIEWED|OPENED|SENT/

export const DOCONCHAIN_DOCUMENT_DECLINED_MESSAGE =
	"A recipient declined this document in DocOnChain. It is not signed, and the notarized PDF cannot be generated. Recreate the signing project to continue."

export const DOCONCHAIN_SIGNATURE_NOT_FINISHED_MESSAGE =
	"DocOnChain does not show your signature yet. Finish signing in the DocOnChain tab before confirming. If you declined or closed without finishing, choose No."

/**
 * Pre-signed IEN: the uploaded PDF may already show the ENP as signed on DocOnChain before the
 * live session. Only treat the notary as signed when completion/signature timestamps are at or
 * after the in-person session started.
 */
export function resolvePreSignedNotarySignedAt(args: {
	sessionStartedAt: Date
	/** When set (REN presigned plot flow), only accept ENP signature strictly after plot confirm. */
	plotCompletedAt?: Date | null
	dcSigner: { signedAt: Date | null; status?: string } | undefined
	details: DoconchainProjectDetailsSnapshot
}): Date | null {
	const { sessionStartedAt, plotCompletedAt, dcSigner, details } = args
	const signerStatus = (dcSigner?.status ?? "").trim().toUpperCase().replace(/\s+/g, "_")
	const signerLooksComplete =
		signerStatus === "SIGNED" ||
		signerStatus === "COMPLETE" ||
		signerStatus === "COMPLETED" ||
		signerStatus === "DONE"
	const signerStillWaiting = signerStatus === "PENDING" || signerStatus === "WAITING"

	const pickTimestamp = (candidate: Date | null | undefined): Date | null => {
		if (!candidate) return null
		if (plotCompletedAt && candidate < plotCompletedAt) return null
		if (candidate < sessionStartedAt) return null
		return candidate
	}

	if (plotCompletedAt) {
		const dcSignedAt = pickTimestamp(dcSigner?.signedAt)
		if (dcSignedAt) return dcSignedAt

		if (isDoconchainProjectCompleted(details)) {
			const fromProject = pickTimestamp(details.completedAt)
			if (fromProject) return fromProject
			if (signerLooksComplete && dcSigner?.signedAt) {
				const fromSigner = pickTimestamp(dcSigner.signedAt)
				if (fromSigner) return fromSigner
			}
			if (signerLooksComplete || details.completedAt) {
				const fallback = pickTimestamp(details.completedAt ?? dcSigner?.signedAt)
				if (fallback) return fallback
			}
		}

		if (signerLooksComplete && !signerStillWaiting) {
			const fromSigner = pickTimestamp(dcSigner?.signedAt)
			if (fromSigner) return fromSigner
			// Live post-plot seal: DC may report SIGNED before signed_at refreshes.
			return pickTimestamp(new Date())
		}

		return null
	}

	if (details.completedAt && details.completedAt >= sessionStartedAt) {
		return details.completedAt
	}
	const dcSignedAt = dcSigner?.signedAt
	if (dcSignedAt && dcSignedAt >= sessionStartedAt) {
		return dcSignedAt
	}
	return null
}
