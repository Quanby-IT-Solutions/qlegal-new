/** Row shape used when collapsing duplicate appointment document links by file bytes. */
export type AppointmentDocumentLinkRow = {
	fileObjectId: string
	sha256: string
	displayName: string | null
	linkedAt: Date
}

/**
 * One link per unique file content (sha256). When hashes are missing, falls back to file id.
 * Prefers the row with a human-readable display name.
 */
export function dedupeAppointmentDocumentLinksByContent<T extends AppointmentDocumentLinkRow>(
	links: T[]
): T[] {
	const byHash = new Map<string, T>()
	for (const link of links) {
		const hash = link.sha256.trim()
		const key = hash.length > 0 ? hash : `id:${link.fileObjectId}`
		const existing = byHash.get(key)
		if (!existing) {
			byHash.set(key, link)
			continue
		}
		const existingNamed = Boolean(existing.displayName?.trim())
		const incomingNamed = Boolean(link.displayName?.trim())
		if (!existingNamed && incomingNamed) {
			byHash.set(key, link)
		}
	}
	return [...byHash.values()].sort(
		(a, b) => new Date(b.linkedAt).getTime() - new Date(a.linkedAt).getTime()
	)
}

export type FileObjectContentMeta = {
	id: string
	sha256: string
}

/**
 * Collapse a list of file object ids to one id per unique sha256 (stable order).
 * Prefers ids whose optional displayName map entry is non-empty.
 */
export function dedupeFileObjectIdsByContent(
	fileObjectIds: string[],
	metaById: Map<string, FileObjectContentMeta>,
	displayNameById?: Map<string, string | null | undefined>
): string[] {
	const seen = new Map<string, string>()
	const order: string[] = []

	for (const id of fileObjectIds) {
		const meta = metaById.get(id)
		const hash = meta?.sha256.trim() ?? ""
		const key = hash.length > 0 ? hash : `id:${id}`
		const existingId = seen.get(key)
		if (!existingId) {
			seen.set(key, id)
			order.push(id)
			continue
		}
		const existingNamed = Boolean(displayNameById?.get(existingId)?.trim())
		const incomingNamed = Boolean(displayNameById?.get(id)?.trim())
		if (!existingNamed && incomingNamed) {
			const idx = order.indexOf(existingId)
			if (idx >= 0) order[idx] = id
			seen.set(key, id)
		}
	}

	return order
}
