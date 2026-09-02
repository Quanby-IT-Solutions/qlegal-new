import {
	parseRegistryActDoconchainProjectUuid,
	parseRegistryActFileObjectId,
} from "./registry-act-dedupe-key"

/** Treat 0 / negative / missing as unset so defaults are not blocked by a literal 0. */
export function positiveFeePhp(value: number | null | undefined): number | null {
	if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return null
	return value
}

export type RegistryActCanonicalRow = {
	id: string
	feePhp: number | null
	scExternalRef: string | null
	scStatus: string | null
	description: string | null
	documentUrl: string | null
	completionStatus: string | null
	parties: unknown
	appointmentId: string | null
	updatedAt: Date | null
}

export function scoreRegistryActRow(row: RegistryActCanonicalRow): number {
	let score = 0
	if (parseRegistryActDoconchainProjectUuid(row.description)) score += 40
	if (parseRegistryActFileObjectId(row.description)) score += 20
	if (row.scExternalRef?.trim()) score += 80
	if (row.scStatus === "synced" || row.scStatus === "approved") score += 60
	if (row.documentUrl?.trim()) score += 30
	if (row.completionStatus === "completed") score += 10
	const parties = row.parties as { name: string }[]
	if (parties.length > 0 && parties[0]?.name !== "Pending") score += 15
	if (row.appointmentId) score += 5
	if (positiveFeePhp(row.feePhp) !== null) score += 20
	return score
}

export type PickCanonicalRegistryActOptions = {
	/** When set, prefer the row whose description references this DocOnChain project. */
	preferDoconchainProjectUuid?: string | null
}

/**
 * Choose the registry act to keep when duplicates exist for the same meeting document.
 * Appointment fee wins over SC sync metadata — a ₱500 default row must not beat ₱50,030.
 */
export function pickCanonicalRegistryActRow<T extends RegistryActCanonicalRow>(
	rows: T[],
	options?: PickCanonicalRegistryActOptions
): T {
	const preferUuid = options?.preferDoconchainProjectUuid?.trim() || null

	return rows.reduce((best, cur) => {
		if (preferUuid) {
			const bestMatches = parseRegistryActDoconchainProjectUuid(best.description) === preferUuid
			const curMatches = parseRegistryActDoconchainProjectUuid(cur.description) === preferUuid
			if (bestMatches !== curMatches) return curMatches ? cur : best
		}

		const bestFee = positiveFeePhp(best.feePhp) ?? 0
		const curFee = positiveFeePhp(cur.feePhp) ?? 0
		if (curFee !== bestFee) return curFee > bestFee ? cur : best

		const bestScore = scoreRegistryActRow(best)
		const curScore = scoreRegistryActRow(cur)
		if (curScore !== bestScore) return curScore > bestScore ? cur : best

		const bestTime = best.updatedAt?.getTime() ?? 0
		const curTime = cur.updatedAt?.getTime() ?? 0
		return curTime >= bestTime ? cur : best
	})
}

/** Never downgrade a stored fee to the ENP directory default when a higher fee is already on file. */
export function mergeRegistryActFeePhpForUpdate(args: {
	existingFeePhp: number | null | undefined
	resolvedFeePhp: number
	defaultFeePhp: number
}): number {
	const existing = positiveFeePhp(args.existingFeePhp)
	if (existing === null) return args.resolvedFeePhp
	if (args.resolvedFeePhp > existing) return args.resolvedFeePhp
	if (args.resolvedFeePhp === args.defaultFeePhp && existing > args.resolvedFeePhp) {
		return existing
	}
	return args.resolvedFeePhp
}
