import type { NotarizedDocumentVersion } from "@repo/contracts"

export type ScUploadStatus =
	| "pending"
	| "uploaded"
	| "failed"
	| "missing_pdf"
	| "reupload_pending"
	| "reupload_failed"
	| null

export type BadgeVariant = "secondary" | "outline" | "destructive" | "ghost"

/**
 * Compact SC column on the list (design §5). Quiet statuses are muted, never green. T-015b:
 * `SC failed` > `SC pending` > `SC record differs` > `Synced` > `Not sent`.
 */
export function scUploadBadge(
	scUploadStatus: ScUploadStatus,
	scStatus: string | null,
	recordDiffers = false
): { label: string; variant: BadgeVariant; muted: boolean; warning?: boolean } {
	if (scUploadStatus === "reupload_pending") {
		return { label: "SC pending", variant: "outline", muted: false }
	}
	if (scUploadStatus === "reupload_failed") {
		return { label: "SC failed", variant: "destructive", muted: false }
	}
	if (recordDiffers) {
		return { label: "SC record differs", variant: "outline", muted: false, warning: true }
	}
	if (scStatus === "synced" || scStatus === "approved" || scUploadStatus === "uploaded") {
		return { label: "Synced", variant: "ghost", muted: true }
	}
	return { label: "Not sent", variant: "ghost", muted: true }
}

/** Full phrase on detail and history. */
export function scUploadPhrase(scUploadStatus: ScUploadStatus, scStatus: string | null): string {
	if (scUploadStatus === "reupload_pending") return "SC re-upload pending"
	if (scUploadStatus === "reupload_failed") return "SC re-upload failed"
	if (scStatus === "synced" || scStatus === "approved" || scUploadStatus === "uploaded") {
		return "Synced"
	}
	return "Not sent to the Supreme Court"
}

/** Signature status for a version (design §8.2). */
export function signatureStatusLabel(
	version: Pick<NotarizedDocumentVersion, "revisionNumber" | "platformSealed" | "padesLevel">
): string {
	if (version.revisionNumber === 0) return "ENP + platform seal"
	if (version.platformSealed) return `Platform-sealed (${version.padesLevel ?? "B-B"})`
	return "Unsealed copy"
}

/** "Revision" column: "Original" or "Revised" + `rN · date`. */
export function revisionColumn(currentRevisionNumber: number): {
	revised: boolean
	label: string
} {
	return currentRevisionNumber > 0
		? { revised: true, label: `r${currentRevisionNumber}` }
		: { revised: false, label: "Original" }
}

/** Header autosave text (design §6.1). */
export function autosaveLabel(
	state: "idle" | "saving" | "saved" | "error",
	savedAt: number | null,
	now: number
): string {
	if (state === "saving") return "Saving…"
	if (state === "error") return "Couldn't save — retry"
	if (!savedAt) return ""
	const seconds = Math.max(0, Math.round((now - savedAt) / 1000))
	if (seconds < 5) return "Saved just now"
	if (seconds < 60) return `Saved ${seconds} seconds ago`
	const minutes = Math.round(seconds / 60)
	return minutes === 1 ? "Saved 1 minute ago" : `Saved ${minutes} minutes ago`
}

/** First 12 hex characters, grouped for reading. */
export function shortSha256(sha256: string): string {
	return sha256.slice(0, 12)
}

/** Field names in the diff, as the admin reads them. */
export const AFFIANT_FIELD_LABELS: Record<string, string> = {
	fullName: "Full name",
	idType: "ID type",
	idNumber: "ID number",
	issuedOn: "Issued on",
	issuedPlace: "Issued at",
}

/** System diff rows (not admin edits). */
export const SYSTEM_FIELD_LABELS: Record<string, string> = {
	"notarialRegistryId": "Notarial Registry ID refreshed",
	"includeTextFields": "Print the signers' text/date fields",
	"certificate.title": "Certificate title",
	"certificate.clauseTemplate": "Notarial wording template",
	"certificate.pageCountLine": "Page-count line",
}

export const SC_RECORD_DIFFERS_TOOLTIP =
	"The corrected PDF was re-uploaded on the same NRN. The Supreme Court's own record still has the original act type or notarial wording."
