import { registryActNeedsMeetingPopulate } from "./lib/registry-act-populate-guard"

const MEETING_FILE_DEDUPE_PREFIX = "qlegal-file:"

export function parseDocumentFileObjectId(description: string | null | undefined): string | null {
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

/**
 * Replace only the `qlegal-file:` segment; preserve dc / code / mode markers.
 * When there is no description yet, returns a bare file marker for `toFileId`.
 */
export function rewriteRegistryActFileMarker(
	description: string | null | undefined,
	fromFileId: string,
	toFileId: string
): string {
	const from = fromFileId.trim()
	const to = toFileId.trim()
	if (!to) return description?.trim() ?? ""
	if (!from || from === to) {
		const current = description?.trim() ?? ""
		return current || `${MEETING_FILE_DEDUPE_PREFIX}${to}`
	}

	const current = description?.trim() ?? ""
	if (!current) return `${MEETING_FILE_DEDUPE_PREFIX}${to}`

	const segments = current.includes("|") ? current.split("|") : [current]
	let rewritten = false
	const next = segments.map(part => {
		const segment = part.trim()
		if (!segment.startsWith(MEETING_FILE_DEDUPE_PREFIX)) return segment
		const id = segment.slice(MEETING_FILE_DEDUPE_PREFIX.length).trim()
		if (id !== from) return segment
		rewritten = true
		return `${MEETING_FILE_DEDUPE_PREFIX}${to}`
	})
	if (rewritten) return next.join("|")

	if (parseDocumentFileObjectId(current) === null && current.includes(from)) {
		return current.split(from).join(to)
	}

	return current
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

export type SelectRegistryActForMeetingDocumentOptions = {
	/** Locked Doc No for this meeting document — reuse a stale reserved shell after file replace. */
	edstEntryNumber?: string | null
	/**
	 * Live appointment document file ids. Used so entry-number fallback never steals another
	 * document's act when that act's `qlegal-file:` marker still points at a current file.
	 */
	liveFileObjectIds?: Iterable<string>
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
		entryNumber?: string | null
		completionStatus?: string | null
		incompleteReason?: string | null
	},
>(
	actRows: T[],
	documentFileId: string,
	options?: SelectRegistryActForMeetingDocumentOptions
): T | null {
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

	const entryNumber = options?.edstEntryNumber?.trim()
	if (entryNumber) {
		const liveFileIds = new Set(
			[...(options?.liveFileObjectIds ?? [])].map(id => id.trim()).filter(Boolean)
		)
		const byEntry = actRows.find(row => {
			if ((row.entryNumber?.trim() ?? "") !== entryNumber) return false
			if (row.completionStatus === "void") return false
			if (
				!registryActNeedsMeetingPopulate({
					completionStatus: row.completionStatus ?? null,
					incompleteReason: row.incompleteReason,
					parties: row.parties,
				})
			) {
				return false
			}
			const markedFile = parseDocumentFileObjectId(row.description)
			if (markedFile && markedFile !== documentFileId && liveFileIds.has(markedFile)) {
				return false
			}
			return true
		})
		if (byEntry) return byEntry
	}

	if (actRows.length === 1) {
		const alone = actRows[0]!
		const parsed = parseDocumentFileObjectId(alone.description)
		if (!parsed && isUnresolvedDoconchainStampAct(alone)) {
			return alone
		}
	}

	return null
}
