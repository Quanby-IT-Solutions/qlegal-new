/**
 * Human-readable S3/object-storage key layout for QLegal documents.
 *
 * New keys:
 *   QuanbyLegal/{org}/{person}/documents/{subOrgId}/{objectId}/{filename}
 *
 * Legacy keys (still readable):
 *   {subOrgId}/{objectId}/{filename}
 */

export const DOCUMENT_STORAGE_PLATFORM = "QuanbyLegal"

export function safePathSegment(raw: string, fallback: string): string {
	const cleaned = raw
		.normalize("NFKC")
		.replace(/[/\\]+/g, "-")
		.replace(/[\u0000-\u001f\u007f]/g, "")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, 120)
	return cleaned.length > 0 ? cleaned : fallback
}

export function safeOriginalFileName(name: string): string {
	const base = name
		.replace(/^.*[/\\]/, "")
		.replace(/[^\w.\-]+/g, "_")
		.slice(0, 200)
	return base.length > 0 ? base : "upload.bin"
}

/**
 * T-009 M2: folder labels for staff uploads (e.g. QChat attachments). Fixed words, so a storage
 * key never names the staff member.
 */
export const STAFF_STORAGE_LABELS = { orgName: "QLegal", personName: "Team" } as const

/** T-009 M2: `attachment.{ext}` for a staff upload's storage key (the original name stays in the DB). */
export function neutralStaffStorageFileName(originalName: string): string {
	const ext = /\.([A-Za-z0-9]{1,8})$/.exec(originalName.trim())?.[1]?.toLowerCase()
	return ext ? `attachment.${ext}` : "attachment"
}

export function buildDocumentStorageKey(args: {
	orgName: string
	personName: string
	subOrgId: string
	objectId: string
	originalName: string
}): string {
	const org = safePathSegment(args.orgName, "Workspace")
	const person = safePathSegment(args.personName, "Unknown")
	const fileName = safeOriginalFileName(args.originalName)
	return `${DOCUMENT_STORAGE_PLATFORM}/${org}/${person}/documents/${args.subOrgId}/${args.objectId}/${fileName}`
}

/** True for legacy `{subOrgId}/…` or new `…/documents/{subOrgId}/…` keys. */
export function isTenantOwnedStorageKey(key: string, subOrgId: string): boolean {
	if (!subOrgId || !key) return false
	const legacyPrefix = `${subOrgId}/`
	if (key.startsWith(legacyPrefix) && key.length > legacyPrefix.length) {
		return true
	}
	const marker = `/documents/${subOrgId}/`
	const idx = key.indexOf(marker)
	if (idx < 0) return false
	return key.length > idx + marker.length
}
