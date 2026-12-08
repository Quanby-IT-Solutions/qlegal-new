import {
	displayEntryNumber,
	isCancelledRegistryAct,
	type RegistryAct,
} from "./fixtures"

/** Carries cancelled-ENB renotarization fee remarks into Upload for client / quote flows. */
export const PENDING_NOTARIAL_FEE_REMARKS_KEY = "qlegal.pendingNotarialFeeRemarks"

/** Multi-document renotarization payload (siblings from the same cancelled appointment). */
export const PENDING_RENOTARIZATION_HANDOFF_KEY = "qlegal.pendingRenotarizationHandoff"

/**
 * Maps freshly re-uploaded fileObjectIds → per-entry renotarization fee remarks.
 * Written when Upload for client finishes seeding sibling PDFs.
 */
export const PENDING_RENOTARIZATION_FEE_REMARKS_BY_FILE_KEY =
	"qlegal.pendingRenotarizationFeeRemarksByFile"

export const RENOTARIZATION_FEE_REMARKS_PREFIX = "Re-notarization for entry number "

export type RenotarizationHandoffSibling = {
	actId: string
	entryNumber: string
	documentFileObjectId: string | null
	documentTitle: string
	feeRemarks: string
}

export type RenotarizationHandoffPayload = {
	appointmentId: string | null
	sourceActId: string
	siblings: RenotarizationHandoffSibling[]
}

export function formatRenotarizationFeeRemarks(entryNumber: string): string {
	const trimmed = entryNumber.trim()
	return `${RENOTARIZATION_FEE_REMARKS_PREFIX}${trimmed}`
}

/** True when remarks were seeded from a cancelled-ENB renotarization handoff. */
export function isLockedRenotarizationFeeRemarks(value: string | null | undefined): boolean {
	const trimmed = value?.trim() ?? ""
	if (!trimmed.startsWith(RENOTARIZATION_FEE_REMARKS_PREFIX)) return false
	return trimmed.slice(RENOTARIZATION_FEE_REMARKS_PREFIX.length).trim().length > 0
}

/**
 * Cancelled registry acts that share `act.appointmentId` (same multi-doc booking).
 * Falls back to `[act]` when the open act has no appointment id.
 */
export function cancelledSiblingActsForRenotarization(
	act: RegistryAct,
	acts: readonly RegistryAct[]
): RegistryAct[] {
	const appointmentId = act.appointmentId?.trim() || null
	if (!appointmentId) return [act]

	const siblings = acts.filter(
		candidate =>
			candidate.appointmentId === appointmentId && isCancelledRegistryAct(candidate)
	)
	if (siblings.length === 0) return [act]

	return siblings.toSorted((a, b) => {
		const entryCmp = displayEntryNumber(a).localeCompare(displayEntryNumber(b))
		if (entryCmp !== 0) return entryCmp
		return a.id.localeCompare(b.id)
	})
}

export function buildRenotarizationHandoffPayload(
	sourceAct: RegistryAct,
	siblings: readonly RegistryAct[]
): RenotarizationHandoffPayload {
	const list = siblings.length > 0 ? siblings : [sourceAct]
	return {
		appointmentId: sourceAct.appointmentId?.trim() || null,
		sourceActId: sourceAct.id,
		siblings: list.map(sibling => {
			const entryNumber = displayEntryNumber(sibling)
			return {
				actId: sibling.id,
				entryNumber,
				documentFileObjectId: sibling.documentFileObjectId?.trim() || null,
				documentTitle: sibling.documentTitle?.trim() || entryNumber,
				feeRemarks: formatRenotarizationFeeRemarks(entryNumber),
			}
		}),
	}
}

export function setPendingNotarialFeeRemarks(remarks: string): void {
	if (typeof window === "undefined") return
	const trimmed = remarks.trim()
	if (!trimmed) return
	try {
		sessionStorage.setItem(PENDING_NOTARIAL_FEE_REMARKS_KEY, trimmed)
	} catch {
		// Ignore quota / private mode failures.
	}
}

export function peekPendingNotarialFeeRemarks(): string | null {
	if (typeof window === "undefined") return null
	try {
		const raw = sessionStorage.getItem(PENDING_NOTARIAL_FEE_REMARKS_KEY)
		const trimmed = raw?.trim() ?? ""
		return trimmed.length > 0 ? trimmed : null
	} catch {
		return null
	}
}

/** Read and clear pending remarks so they apply only once. */
export function consumePendingNotarialFeeRemarks(): string | null {
	const pending = peekPendingNotarialFeeRemarks()
	if (!pending) return null
	if (typeof window === "undefined") return pending
	try {
		sessionStorage.removeItem(PENDING_NOTARIAL_FEE_REMARKS_KEY)
	} catch {
		// ignore
	}
	return pending
}

/** Prefill empty remarks from handoff; returns `existing` when already set. */
export function applyPendingNotarialFeeRemarks(existing: string | null | undefined): string {
	const current = existing?.trim() ?? ""
	if (current) return current
	return consumePendingNotarialFeeRemarks() ?? ""
}

export function setPendingRenotarizationHandoff(payload: RenotarizationHandoffPayload): void {
	if (typeof window === "undefined") return
	if (!payload.siblings.length) return
	try {
		sessionStorage.setItem(PENDING_RENOTARIZATION_HANDOFF_KEY, JSON.stringify(payload))
		const primary =
			payload.siblings.find(s => s.actId === payload.sourceActId)?.feeRemarks ??
			payload.siblings[0]?.feeRemarks
		if (primary) setPendingNotarialFeeRemarks(primary)
	} catch {
		// Ignore quota / private mode failures.
	}
}

function parseHandoffPayload(raw: string | null): RenotarizationHandoffPayload | null {
	if (!raw?.trim()) return null
	try {
		const parsed = JSON.parse(raw) as Partial<RenotarizationHandoffPayload>
		if (!parsed || typeof parsed !== "object") return null
		if (typeof parsed.sourceActId !== "string" || !parsed.sourceActId.trim()) return null
		if (!Array.isArray(parsed.siblings) || parsed.siblings.length === 0) return null
		const siblings: RenotarizationHandoffSibling[] = []
		for (const item of parsed.siblings) {
			if (!item || typeof item !== "object") continue
			const actId = typeof item.actId === "string" ? item.actId.trim() : ""
			const entryNumber = typeof item.entryNumber === "string" ? item.entryNumber.trim() : ""
			if (!actId || !entryNumber) continue
			const documentFileObjectId =
				typeof item.documentFileObjectId === "string" && item.documentFileObjectId.trim()
					? item.documentFileObjectId.trim()
					: null
			const documentTitle =
				typeof item.documentTitle === "string" && item.documentTitle.trim()
					? item.documentTitle.trim()
					: entryNumber
			const feeRemarks =
				typeof item.feeRemarks === "string" && item.feeRemarks.trim()
					? item.feeRemarks.trim()
					: formatRenotarizationFeeRemarks(entryNumber)
			siblings.push({
				actId,
				entryNumber,
				documentFileObjectId,
				documentTitle,
				feeRemarks,
			})
		}
		if (siblings.length === 0) return null
		return {
			appointmentId:
				typeof parsed.appointmentId === "string" && parsed.appointmentId.trim()
					? parsed.appointmentId.trim()
					: null,
			sourceActId: parsed.sourceActId.trim(),
			siblings,
		}
	} catch {
		return null
	}
}

export function peekPendingRenotarizationHandoff(): RenotarizationHandoffPayload | null {
	if (typeof window === "undefined") return null
	try {
		return parseHandoffPayload(sessionStorage.getItem(PENDING_RENOTARIZATION_HANDOFF_KEY))
	} catch {
		return null
	}
}

/** Read and clear the multi-doc renotarization handoff. */
export function consumePendingRenotarizationHandoff(): RenotarizationHandoffPayload | null {
	const pending = peekPendingRenotarizationHandoff()
	if (!pending) return null
	if (typeof window === "undefined") return pending
	try {
		sessionStorage.removeItem(PENDING_RENOTARIZATION_HANDOFF_KEY)
	} catch {
		// ignore
	}
	return pending
}

export function setPendingRenotarizationFeeRemarksByFile(
	remarksByFileObjectId: Record<string, string>
): void {
	if (typeof window === "undefined") return
	const entries = Object.entries(remarksByFileObjectId).filter(
		([id, remarks]) => id.trim() && remarks.trim()
	)
	if (entries.length === 0) return
	try {
		sessionStorage.setItem(
			PENDING_RENOTARIZATION_FEE_REMARKS_BY_FILE_KEY,
			JSON.stringify(Object.fromEntries(entries.map(([id, remarks]) => [id, remarks.trim()])))
		)
	} catch {
		// ignore
	}
}

export function peekPendingRenotarizationFeeRemarksByFile(): Record<string, string> | null {
	if (typeof window === "undefined") return null
	try {
		const raw = sessionStorage.getItem(PENDING_RENOTARIZATION_FEE_REMARKS_BY_FILE_KEY)
		if (!raw?.trim()) return null
		const parsed = JSON.parse(raw) as Record<string, unknown>
		if (!parsed || typeof parsed !== "object") return null
		const out: Record<string, string> = {}
		for (const [id, value] of Object.entries(parsed)) {
			if (typeof value === "string" && value.trim()) out[id] = value.trim()
		}
		return Object.keys(out).length > 0 ? out : null
	} catch {
		return null
	}
}

/** Read and clear per-file fee remarks map. */
export function consumePendingRenotarizationFeeRemarksByFile(): Record<string, string> | null {
	const pending = peekPendingRenotarizationFeeRemarksByFile()
	if (!pending) return null
	if (typeof window === "undefined") return pending
	try {
		sessionStorage.removeItem(PENDING_RENOTARIZATION_FEE_REMARKS_BY_FILE_KEY)
	} catch {
		// ignore
	}
	return pending
}

/**
 * Prefiller for multi-line fee forms: prefers per-file renotarization remarks when present,
 * otherwise consumes the legacy single-string handoff once and reuses it for every empty field.
 */
export function createPendingFeeRemarksPrefiller(): (
	existing?: string | null,
	fileObjectId?: string | null
) => string {
	let cachedLegacy: string | null | undefined
	let cachedByFile: Record<string, string> | null | undefined
	return (existing, fileObjectId) => {
		const current = existing?.trim() ?? ""
		if (current) return current
		if (cachedByFile === undefined) {
			cachedByFile = consumePendingRenotarizationFeeRemarksByFile()
		}
		const fileId = fileObjectId?.trim()
		if (fileId && cachedByFile?.[fileId]) return cachedByFile[fileId]!
		if (cachedLegacy === undefined) cachedLegacy = consumePendingNotarialFeeRemarks()
		return cachedLegacy ?? ""
	}
}
