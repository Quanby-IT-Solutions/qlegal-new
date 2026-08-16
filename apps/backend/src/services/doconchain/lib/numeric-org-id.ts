/** DocOnChain move/auto-join `organization_id` is an integer (example: 26), not a UUID. */

export function isNumericDoconchainId(value: string | null | undefined): boolean {
	if (!value) return false
	const trimmed = value.trim()
	return /^\d+$/.test(trimmed) && Number(trimmed) > 0
}

export function pickNumericDoconchainId(
	...values: Array<string | number | null | undefined>
): string | null {
	for (const value of values) {
		if (typeof value === "number" && Number.isInteger(value) && value > 0) {
			return String(value)
		}
		if (typeof value === "string") {
			const trimmed = value.trim()
			if (/^\d+$/.test(trimmed) && Number(trimmed) > 0) return trimmed
		}
	}
	return null
}

/** Prefer integer member/org ids; keep UUIDs as fallback. */
export function preferNumericDoconchainIds(ids: string[]): string[] {
	const numeric: string[] = []
	const rest: string[] = []
	const seen = new Set<string>()
	for (const id of ids) {
		const trimmed = id.trim()
		if (!trimmed || seen.has(trimmed)) continue
		seen.add(trimmed)
		if (isNumericDoconchainId(trimmed)) numeric.push(trimmed)
		else rest.push(trimmed)
	}
	return [...numeric, ...rest]
}

export function matchLiveSubOrganization<T extends { id: string; uuid: string }>(
	orgs: T[],
	...keys: Array<string | null | undefined>
): T | null {
	const needles = [...new Set(keys.map(key => key?.trim()).filter((key): key is string => Boolean(key)))]
	if (needles.length === 0) return null
	return (
		orgs.find(org => needles.some(key => org.id === key || org.uuid === key)) ?? null
	)
}

export function resolveNumericOrganizationId(args: {
	liveId?: string | null
	storedId?: string | null
	storedUuid?: string | null
}): string | null {
	return pickNumericDoconchainId(args.liveId, args.storedId, args.storedUuid)
}
