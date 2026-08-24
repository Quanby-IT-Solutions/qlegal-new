import { isNumericDoconchainId, pickNumericDoconchainId } from "@/services/doconchain/lib/numeric-org-id"

export type DoconchainOrgIdentity = {
	id: string
	uuid: string
	name: string
}

export type StoredDoconchainCredentialIdentity = {
	subOrganizationUuid: string
	doconchainOrganizationId: string | null
	name: string
}

/** All identifiers we might use to re-attach stored rows to a live DocOnChain sub-org. */
export function doconchainOrgLookupKeys(org: {
	id?: string | null
	uuid?: string | null
}): string[] {
	const keys: string[] = []
	const seen = new Set<string>()
	for (const raw of [org.uuid, org.id]) {
		const key = raw?.trim()
		if (!key || seen.has(key)) continue
		seen.add(key)
		keys.push(key)
	}
	return keys
}

export function credentialMatchesOrgKeys(
	credential: StoredDoconchainCredentialIdentity,
	keys: string[]
): boolean {
	if (keys.length === 0) return false
	const storedKeys = [
		credential.subOrganizationUuid?.trim(),
		credential.doconchainOrganizationId?.trim(),
	].filter((key): key is string => Boolean(key))
	return storedKeys.some(stored => keys.includes(stored))
}

/**
 * Prefer exact uuid/id match; fall back to a unique case-insensitive name match
 * among credentials not already claimed by another live org.
 */
export function findCredentialForLiveOrg<T extends StoredDoconchainCredentialIdentity>(
	org: DoconchainOrgIdentity,
	credentials: T[],
	claimedCredentialKeys: Set<string>
): T | null {
	const keys = doconchainOrgLookupKeys(org)
	const available = credentials.filter(row => {
		const pk = row.subOrganizationUuid?.trim()
		return pk && !claimedCredentialKeys.has(pk)
	})

	const byKey =
		available.find(row => credentialMatchesOrgKeys(row, keys)) ??
		null
	if (byKey) return byKey

	const name = org.name.trim().toLowerCase()
	if (!name) return null
	const byName = available.filter(row => row.name.trim().toLowerCase() === name)
	return byName.length === 1 ? (byName[0] ?? null) : null
}

export function credentialNeedsIdentityRepair(
	credential: StoredDoconchainCredentialIdentity,
	org: DoconchainOrgIdentity
): boolean {
	const liveUuid = org.uuid.trim() || org.id.trim()
	const liveId = pickNumericDoconchainId(org.id, org.uuid) || org.id.trim() || null
	const storedUuid = credential.subOrganizationUuid.trim()
	const storedId = credential.doconchainOrganizationId?.trim() || null
	const liveName = org.name.trim()

	if (liveUuid && storedUuid !== liveUuid) return true
	if (liveId && storedId !== liveId) return true
	if (liveName && credential.name.trim() !== liveName) return true
	return false
}

/**
 * Canonical uuid/id after create: prefer the live list row when create response
 * omitted a stable UUID or only returned a numeric id.
 */
export function canonicalizeCreatedDoconchainOrg<T extends DoconchainOrgIdentity>(
	created: T,
	live: DoconchainOrgIdentity | null | undefined
): T {
	if (!live) return created
	const liveUuid = live.uuid.trim()
	const createdUuid = created.uuid.trim()
	const createdId = created.id.trim()
	const preferLiveUuid =
		Boolean(liveUuid) &&
		(!createdUuid ||
			createdUuid === createdId ||
			isNumericDoconchainId(createdUuid) ||
			(liveUuid !== createdUuid && isNumericDoconchainId(createdId)))

	const uuid = preferLiveUuid ? liveUuid : createdUuid || liveUuid || createdId
	const id =
		pickNumericDoconchainId(live.id, created.id) ||
		live.id.trim() ||
		createdId ||
		uuid

	return {
		...created,
		uuid,
		id,
		name: created.name.trim() || live.name.trim() || created.name,
	}
}

export function findLiveOrgForCreated<T extends DoconchainOrgIdentity>(
	created: DoconchainOrgIdentity,
	liveOrgs: T[]
): T | null {
	const keys = doconchainOrgLookupKeys(created)
	const byKey = liveOrgs.find(org => doconchainOrgLookupKeys(org).some(key => keys.includes(key)))
	if (byKey) return byKey

	const name = created.name.trim().toLowerCase()
	if (!name) return null
	const byName = liveOrgs.filter(org => org.name.trim().toLowerCase() === name)
	return byName.length === 1 ? (byName[0] ?? null) : null
}
