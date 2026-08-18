export type SecretaryComposeAttachment = {
	fileObjectId: string
	displayName: string
}

export type SecretaryComposeDraft = {
	conversationId: string
	sourceLabel: string
	attachments: SecretaryComposeAttachment[]
}

const STORAGE_KEY = "qlegal.secretary.compose-draft"

function canUseSessionStorage(): boolean {
	return typeof window !== "undefined" && typeof window.sessionStorage !== "undefined"
}

export function writeSecretaryComposeDraft(draft: SecretaryComposeDraft): void {
	if (!canUseSessionStorage()) return
	const conversationId = draft.conversationId.trim()
	const attachments = draft.attachments.filter(
		file => file.fileObjectId.trim().length > 0 && file.displayName.trim().length > 0
	)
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
		const attachments = parsed.attachments.filter(
			(file): file is SecretaryComposeAttachment =>
				Boolean(
					file &&
						typeof file.fileObjectId === "string" &&
						file.fileObjectId.trim() &&
						typeof file.displayName === "string" &&
						file.displayName.trim()
				)
		)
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
