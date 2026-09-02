const MEETING_FILE_DEDUPE_PREFIX = "qlegal-file:"
const MEETING_DC_DEDUPE_PREFIX = "qlegal-dc:"

export function parseRegistryActFileObjectId(description: string | null | undefined): string | null {
	if (!description?.trim()) return null
	const segments = description.includes("|") ? description.split("|") : [description]
	for (const part of segments) {
		const segment = part.trim()
		if (segment.startsWith(MEETING_FILE_DEDUPE_PREFIX)) {
			return segment.slice(MEETING_FILE_DEDUPE_PREFIX.length).trim() || null
		}
	}
	return null
}

export function parseRegistryActDoconchainProjectUuid(
	description: string | null | undefined
): string | null {
	if (!description?.trim()) return null
	const segments = description.includes("|") ? description.split("|") : [description]
	for (const part of segments) {
		const segment = part.trim()
		if (segment.startsWith(MEETING_DC_DEDUPE_PREFIX)) {
			return segment.slice(MEETING_DC_DEDUPE_PREFIX.length).trim() || null
		}
	}
	return null
}

/** Live SC reference from a prior successful sync (not stub/mock). */
export function hasLiveScExternalRef(ref: string | null | undefined): boolean {
	const raw = ref?.trim() ?? ""
	if (!raw || raw.startsWith("mock_sc_") || raw.startsWith("NRID-STUB-")) return false
	return raw.includes("NRID-")
}

/**
 * Stable key for merging duplicate registry acts.
 * Prefer appointment + file over NRID so recreated DocOnChain projects (new NRID) collapse
 * into one notarial book row per meeting document.
 */
export function registryActDedupeKey(row: {
	id: string
	appointmentId: string | null
	scExternalRef: string | null
	description: string | null
}): string {
	const fileId = parseRegistryActFileObjectId(row.description)
	const appointmentId = row.appointmentId?.trim()
	if (appointmentId && fileId) return `apt-file:${appointmentId}:${fileId}`
	if (fileId) return `file:${fileId}`

	if (hasLiveScExternalRef(row.scExternalRef)) {
		return `nrid:${row.scExternalRef!.trim()}`
	}

	const projectUuid = parseRegistryActDoconchainProjectUuid(row.description)
	if (projectUuid) return `dc:${projectUuid}`
	return `id:${row.id}`
}
