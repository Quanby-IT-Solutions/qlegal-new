export type AdoptBillingAccountInput = {
	id: string
	companyName: string
	enpUserId: string
	enpDisplayName: string
	status: string
	updatedAt: Date
	createdAt: Date
	/** Firm that will own the account after adoption. */
	firmId: string
}

export type AdoptBillingRename = {
	accountId: string
	fromName: string
	toName: string
}

export type AdoptBillingPlan = {
	/** Accounts that keep their company name (or already unique). */
	keepNameAccountIds: string[]
	renames: AdoptBillingRename[]
}

function normalizeCompanyKey(name: string): string {
	return name.trim().toLowerCase()
}

function enpLabel(displayName: string, enpUserId: string): string {
	const trimmed = displayName.trim()
	if (trimmed.length > 0) return trimmed
	return enpUserId.slice(0, 8)
}

/**
 * Build renamed company name for a non-canonical duplicate.
 * Appends account-id suffix when the ENP-qualified name still collides.
 */
export function renamedCompanyName(args: {
	companyName: string
	enpDisplayName: string
	enpUserId: string
	accountId: string
	takenKeys: Set<string>
}): string {
	const base = args.companyName.trim()
	const withEnp = `${base} (${enpLabel(args.enpDisplayName, args.enpUserId)})`
	if (!args.takenKeys.has(normalizeCompanyKey(withEnp))) return withEnp
	return `${withEnp} - ${args.accountId.slice(0, 8)}`
}

function preferCanonical(a: AdoptBillingAccountInput, b: AdoptBillingAccountInput): number {
	const aActive = a.status === "active" ? 0 : 1
	const bActive = b.status === "active" ? 0 : 1
	if (aActive !== bActive) return aActive - bActive
	const updated = b.updatedAt.getTime() - a.updatedAt.getTime()
	if (updated !== 0) return updated
	return a.createdAt.getTime() - b.createdAt.getTime()
}

/**
 * Plan renames so every migrating account ends with a unique company name per firm
 * after adoption (including vs existing firm-shared names).
 *
 * @param migrating - ENP-owned company accounts to convert
 * @param existingFirmSharedNames - company names already firm-shared in that firm
 */
export function planAdoptFirmEnpBillingRenames(
	migrating: AdoptBillingAccountInput[],
	existingFirmSharedNames: Array<{ firmId: string; companyName: string }> = []
): AdoptBillingPlan {
	const takenByFirm = new Map<string, Set<string>>()
	for (const existing of existingFirmSharedNames) {
		const key = normalizeCompanyKey(existing.companyName)
		if (!key) continue
		const set = takenByFirm.get(existing.firmId) ?? new Set()
		set.add(key)
		takenByFirm.set(existing.firmId, set)
	}

	const byFirm = new Map<string, AdoptBillingAccountInput[]>()
	for (const account of migrating) {
		const list = byFirm.get(account.firmId) ?? []
		list.push(account)
		byFirm.set(account.firmId, list)
	}

	const keepNameAccountIds: string[] = []
	const renames: AdoptBillingRename[] = []

	for (const [firmId, accounts] of byFirm) {
		const taken = takenByFirm.get(firmId) ?? new Set()
		takenByFirm.set(firmId, taken)

		const byCompany = new Map<string, AdoptBillingAccountInput[]>()
		for (const account of accounts) {
			const key = normalizeCompanyKey(account.companyName)
			const list = byCompany.get(key) ?? []
			list.push(account)
			byCompany.set(key, list)
		}

		for (const [, group] of byCompany) {
			const sorted = [...group].sort(preferCanonical)
			const nameAlreadyTaken = taken.has(normalizeCompanyKey(sorted[0]!.companyName))
			const startRenameAt = nameAlreadyTaken ? 0 : 1

			if (!nameAlreadyTaken) {
				const canonical = sorted[0]!
				keepNameAccountIds.push(canonical.id)
				taken.add(normalizeCompanyKey(canonical.companyName))
			}

			for (let i = startRenameAt; i < sorted.length; i++) {
				const account = sorted[i]!
				const toName = renamedCompanyName({
					companyName: account.companyName,
					enpDisplayName: account.enpDisplayName,
					enpUserId: account.enpUserId,
					accountId: account.id,
					takenKeys: taken,
				})
				renames.push({
					accountId: account.id,
					fromName: account.companyName.trim(),
					toName,
				})
				taken.add(normalizeCompanyKey(toName))
			}
		}
	}

	return { keepNameAccountIds, renames }
}
