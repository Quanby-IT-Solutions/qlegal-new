export const SECRETARY_DOCUMENT_SHARE_MARKER = "qlegal.secretary-document-share"

export type SecretaryDocumentShareKind = "uploads" | "appointments" | "quicksign"

export type SecretaryDocumentShare = {
	fileObjectId: string
	displayName: string
	enpName: string
	sourceKind: SecretaryDocumentShareKind
	sourceLabel: string
	status?: string
	scheduledAt?: string
	notarizationType?: string | null
	sessionMode?: string
	signingMode?: string
}

const SOURCE_KIND_LABEL: Record<SecretaryDocumentShareKind, string> = {
	uploads: "Document review",
	appointments: "Appointment",
	quicksign: "QuickSign",
}

export function secretaryDocumentShareSourceLabel(kind: SecretaryDocumentShareKind): string {
	return SOURCE_KIND_LABEL[kind]
}

function humanizeToken(value: string): string {
	return value
		.trim()
		.replace(/_/g, " ")
		.replace(/\b\w/g, char => char.toUpperCase())
}

export function secretaryDocumentShareDetails(
	share: SecretaryDocumentShare
): { label: string; value: string }[] {
	const details: { label: string; value: string }[] = []
	const enp = share.enpName.trim() || "Unassigned"
	details.push({ label: "ENP", value: enp })
	details.push({ label: "From", value: secretaryDocumentShareSourceLabel(share.sourceKind) })
	if (share.sourceLabel.trim() && share.sourceLabel.trim() !== share.displayName.trim()) {
		details.push({ label: "Request", value: share.sourceLabel.trim() })
	}
	if (share.status?.trim()) details.push({ label: "Status", value: share.status.trim() })
	if (share.notarizationType?.trim()) {
		details.push({ label: "Notarization", value: humanizeToken(share.notarizationType) })
	}
	if (share.sessionMode?.trim()) {
		details.push({ label: "Session", value: humanizeToken(share.sessionMode) })
	}
	if (share.signingMode?.trim()) {
		details.push({ label: "Signing", value: humanizeToken(share.signingMode) })
	}
	if (share.scheduledAt?.trim()) {
		details.push({ label: "Scheduled", value: share.scheduledAt.trim() })
	}
	return details
}

export function secretaryDocumentSharePreview(share: SecretaryDocumentShare): string {
	const title = share.sourceLabel.trim() || share.displayName.trim() || "document"
	const enp = share.enpName.trim()
	return enp ? `Shared “${title}” for ENP ${enp}` : `Shared “${title}”`
}

export function serializeSecretaryDocumentShare(share: SecretaryDocumentShare): string {
	return `${secretaryDocumentSharePreview(share)}\n${SECRETARY_DOCUMENT_SHARE_MARKER}\n${JSON.stringify(share)}`
}

export function parseSecretaryDocumentShare(
	content: string | null | undefined
): SecretaryDocumentShare | null {
	if (!content) return null
	const markerIndex = content.indexOf(SECRETARY_DOCUMENT_SHARE_MARKER)
	if (markerIndex === -1) return null
	const jsonStart = content.indexOf("{", markerIndex)
	if (jsonStart === -1) return null
	try {
		const parsed = JSON.parse(content.slice(jsonStart)) as Partial<SecretaryDocumentShare>
		if (
			typeof parsed.fileObjectId !== "string" ||
			!parsed.fileObjectId.trim() ||
			typeof parsed.displayName !== "string" ||
			!parsed.displayName.trim()
		) {
			return null
		}
		const sourceKind = parsed.sourceKind
		if (sourceKind !== "uploads" && sourceKind !== "appointments" && sourceKind !== "quicksign") {
			return null
		}
		return {
			fileObjectId: parsed.fileObjectId.trim(),
			displayName: parsed.displayName.trim(),
			enpName: typeof parsed.enpName === "string" ? parsed.enpName.trim() : "",
			sourceKind,
			sourceLabel: typeof parsed.sourceLabel === "string" ? parsed.sourceLabel.trim() : "",
			status:
				typeof parsed.status === "string" && parsed.status.trim()
					? parsed.status.trim()
					: undefined,
			scheduledAt:
				typeof parsed.scheduledAt === "string" && parsed.scheduledAt.trim()
					? parsed.scheduledAt.trim()
					: undefined,
			notarizationType:
				typeof parsed.notarizationType === "string" && parsed.notarizationType.trim()
					? parsed.notarizationType.trim()
					: parsed.notarizationType === null
						? null
						: undefined,
			sessionMode:
				typeof parsed.sessionMode === "string" && parsed.sessionMode.trim()
					? parsed.sessionMode.trim()
					: undefined,
			signingMode:
				typeof parsed.signingMode === "string" && parsed.signingMode.trim()
					? parsed.signingMode.trim()
					: undefined,
		}
	} catch {
		return null
	}
}
