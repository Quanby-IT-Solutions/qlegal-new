import type { SecretaryDocumentShare } from "@/features/messages/lib/secretary-document-share"

export type SecretaryComposeAttachment = SecretaryDocumentShare

export type SecretaryComposeDraft = {
	conversationId: string
	sourceLabel: string
	attachments: SecretaryComposeAttachment[]
}

const STORAGE_KEY = "qlegal.secretary.compose-draft"

function canUseSessionStorage(): boolean {
	return typeof window !== "undefined" && typeof window.sessionStorage !== "undefined"
}

function parseAttachment(value: unknown): SecretaryComposeAttachment | null {
	if (!value || typeof value !== "object") return null
	const file = value as Partial<SecretaryComposeAttachment>
	if (typeof file.fileObjectId !== "string" || !file.fileObjectId.trim()) return null
	if (typeof file.displayName !== "string" || !file.displayName.trim()) return null
	const sourceKind = file.sourceKind
	if (sourceKind !== "uploads" && sourceKind !== "appointments" && sourceKind !== "quicksign") {
		return null
	}
	return {
		fileObjectId: file.fileObjectId.trim(),
		displayName: file.displayName.trim(),
		enpName: typeof file.enpName === "string" ? file.enpName.trim() : "",
		sourceKind,
		sourceLabel: typeof file.sourceLabel === "string" ? file.sourceLabel.trim() : "",
		status: typeof file.status === "string" && file.status.trim() ? file.status.trim() : undefined,
		scheduledAt:
			typeof file.scheduledAt === "string" && file.scheduledAt.trim()
				? file.scheduledAt.trim()
				: undefined,
		notarizationType:
			typeof file.notarizationType === "string" && file.notarizationType.trim()
				? file.notarizationType.trim()
				: file.notarizationType === null
					? null
					: undefined,
		sessionMode:
			typeof file.sessionMode === "string" && file.sessionMode.trim()
				? file.sessionMode.trim()
				: undefined,
		signingMode:
			typeof file.signingMode === "string" && file.signingMode.trim()
				? file.signingMode.trim()
				: undefined,
	}
}

export function writeSecretaryComposeDraft(draft: SecretaryComposeDraft): void {
	if (!canUseSessionStorage()) return
	const conversationId = draft.conversationId.trim()
	const attachments = draft.attachments
		.map(parseAttachment)
		.filter((file): file is SecretaryComposeAttachment => file !== null)
	if (!conversationId || attachments.length === 0) return
	window.sessionStorage.setItem(
		STORAGE_KEY,
		JSON.stringify({
			conversationId,
			sourceLabel: draft.sourceLabel.trim(),
			attachments,
		} satisfies SecretaryComposeDraft)
	)
}

export function readSecretaryComposeDraft(): SecretaryComposeDraft | null {
	if (!canUseSessionStorage()) return null
	const raw = window.sessionStorage.getItem(STORAGE_KEY)
	if (!raw) return null
	try {
		const parsed = JSON.parse(raw) as Partial<SecretaryComposeDraft>
		if (typeof parsed.conversationId !== "string" || !parsed.conversationId.trim()) return null
		if (!Array.isArray(parsed.attachments)) return null
		const attachments = parsed.attachments
			.map(parseAttachment)
			.filter((file): file is SecretaryComposeAttachment => file !== null)
		if (attachments.length === 0) return null
		return {
			conversationId: parsed.conversationId.trim(),
			sourceLabel: typeof parsed.sourceLabel === "string" ? parsed.sourceLabel.trim() : "",
			attachments,
		}
	} catch {
		return null
	}
}

export function clearSecretaryComposeDraft(conversationId?: string): void {
	if (!canUseSessionStorage()) return
	if (!conversationId) {
		window.sessionStorage.removeItem(STORAGE_KEY)
		return
	}
	const current = readSecretaryComposeDraft()
	if (!current || current.conversationId === conversationId) {
		window.sessionStorage.removeItem(STORAGE_KEY)
	}
}
