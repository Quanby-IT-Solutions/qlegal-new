const MEETING_FILE_DEDUPE_PREFIX = "qlegal-file:"

function parseDocumentFileObjectId(description: string | null | undefined): string | null {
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

function positiveFeePhp(value: number | null | undefined): number | null {
	if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return null
	return value
}

function isUnresolvedDoconchainStampAct(row: {
	title: string
	documentUrl: string | null
	feePhp: number | null
	parties: unknown
}): boolean {
	const parties = row.parties as { name?: string }[]
	const pendingOnly =
		Array.isArray(parties) &&
		parties.length > 0 &&
		parties.every(p => {
			const name = p.name?.trim() ?? ""
			return !name || name === "Pending"
		})
	if (!pendingOnly) return false
	const noDocument = !row.documentUrl?.trim()
	const noPositiveFee = positiveFeePhp(row.feePhp) === null
	const pendingTitle = /pending notarization/i.test(row.title ?? "")
	return noDocument && (noPositiveFee || pendingTitle)
}

/**
 * Pick the registry act for one meeting document among acts for the same appointment.
 * Must never return another document's act — that caused multi-doc REN/IEN sessions to
 * overwrite the first entry instead of creating one row per document.
 */
export function selectRegistryActRowForMeetingDocument<
	T extends {
		description: string | null
		title: string
		documentUrl: string | null
		feePhp: number | null
		parties: unknown
	},
>(actRows: T[], documentFileId: string): T | null {
	if (actRows.length === 0) return null

	const byParsedFileId = actRows.find(
		row => parseDocumentFileObjectId(row.description) === documentFileId
	)
	if (byParsedFileId) return byParsedFileId

	const byDescriptionContains = actRows.find(row => {
		const parsedFile = parseDocumentFileObjectId(row.description)
		if (parsedFile) return false
		return Boolean(row.description?.includes(documentFileId))
	})
	if (byDescriptionContains) return byDescriptionContains

	if (actRows.length === 1) {
		const alone = actRows[0]!
		const parsed = parseDocumentFileObjectId(alone.description)
		if (!parsed && isUnresolvedDoconchainStampAct(alone)) {
			return alone
		}
	}

	return null
}
