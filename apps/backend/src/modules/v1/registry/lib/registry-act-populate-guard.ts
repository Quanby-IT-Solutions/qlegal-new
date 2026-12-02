/**
 * Reserved quote-paid / DocOnChain stamp shells must be refreshed by meeting populate.
 * Presence of a registry row alone is not enough — empty parties or "awaiting session"
 * means the notarial book (and SC sync) still need a real finalize pass.
 *
 * Keep this module free of Nest/DB imports so unit tests stay pure.
 */

/** Must match `AWAITING_NOTARIZATION_REASON` in reserve-enb-on-quote-paid.ts */
export const AWAITING_NOTARIZATION_REASON = "Awaiting notarization session"

/** Must match `SESSION_ENDED_WITHOUT_NOTARIZATION_REASON` in reserve-enb-on-quote-paid.ts */
export const SESSION_ENDED_WITHOUT_NOTARIZATION_REASON = "Session ended without notarization"

export const MID_SESSION_INCOMPLETE_REASON = "Awaiting end of notarization session"

type PopulateCheckRow = {
	completionStatus: string | null
	incompleteReason?: string | null
	parties: unknown
}

function hasRealPartyName(parties: unknown): boolean {
	if (!Array.isArray(parties)) return false
	return parties.some(p => {
		if (!p || typeof p !== "object") return false
		const name = "name" in p && typeof p.name === "string" ? p.name.trim() : ""
		return name.length > 0 && name !== "Pending"
	})
}

/** True when meeting-end / signature sync must still write parties and/or completion. */
export function registryActNeedsMeetingPopulate(row: PopulateCheckRow): boolean {
	if (row.completionStatus === "void") return false
	const reason = row.incompleteReason?.trim() ?? ""
	/** Terminal unfinished-end reason — do not keep asking populate to finalize. */
	if (reason === SESSION_ENDED_WITHOUT_NOTARIZATION_REASON) return false
	if (!hasRealPartyName(row.parties)) return true
	if (row.completionStatus === "completed") return false
	return (
		row.completionStatus === "incomplete" &&
		(reason === AWAITING_NOTARIZATION_REASON ||
			reason === MID_SESSION_INCOMPLETE_REASON ||
			reason.length === 0)
	)
}

/**
 * QUA-609: a QSIGN project whose notarized package is sealed. Sealing is the completion event, so
 * registry sync must treat it as completed without any DocOnChain project UUID. Anything short of
 * a committed seal (status, package file and seal time all present) is not sealed.
 */
export function isSealedQsignProject(project: {
	signingProvider?: string | null
	status?: string | null
	notarizedFileObjectId?: string | null
	sealedAt?: Date | string | null
}): boolean {
	return (
		project.signingProvider === "qsign" &&
		project.status === "completed" &&
		Boolean(project.notarizedFileObjectId?.trim()) &&
		Boolean(project.sealedAt)
	)
}

/**
 * A notarization whose signing package is finished: a sealed QSIGN project, or a
 * DocOnChain / DocuSign project already marked completed. Mid-session registry
 * sync must publish these to the book without waiting for End Session / Done.
 */
export function isCompletedNotarizationProject(project: {
	signingProvider?: string | null
	status?: string | null
	notarizedFileObjectId?: string | null
	sealedAt?: Date | string | null
	completedAt?: Date | string | null
}): boolean {
	if (isSealedQsignProject(project)) return true
	if (project.status !== "completed") return false
	return Boolean(project.notarizedFileObjectId?.trim() || project.completedAt)
}

/**
 * When duplicate QuickSign rows exist for one document (shell without DocOnChain UUID +
 * live project with UUID), prefer the row that can actually drive registry populate.
 */
export function pickQuicksignProjectForRegistryPopulate<
	T extends {
		doconchainProjectUuid: string | null
		signingMode: string | null
		signingProvider?: string | null
		status?: string | null
		notarizedFileObjectId?: string | null
		sealedAt?: Date | string | null
	},
>(projects: T[]): T | null {
	if (projects.length === 0) return null
	const withUuid = projects.find(p => Boolean(p.doconchainProjectUuid?.trim()))
	if (withUuid) return withUuid
	const sealedQsign = projects.find(p => isSealedQsignProject(p))
	if (sealedQsign) return sealedQsign
	const preSigned = projects.find(p => p.signingMode === "pre_signed")
	if (preSigned) return preSigned
	return projects[0] ?? null
}
