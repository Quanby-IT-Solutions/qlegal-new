import type { NotaryDirectoryEntry } from "@repo/contracts"

/** T-014 §8.1: label for an ENP with no enterprise name in a firm pool (should not happen). */
export const UNNAMED_ENTERPRISE = "Other notaries"

export function enterpriseGroupName(entry: Pick<NotaryDirectoryEntry, "enterpriseName">): string {
	return entry.enterpriseName?.trim() || UNNAMED_ENTERPRISE
}

/** Chip options: the viewer's own enterprise first, then the rest A–Z. */
export function enterpriseChipOptions(
	entries: Pick<NotaryDirectoryEntry, "enterpriseName">[],
	ownName: string | null
): string[] {
	const names = [...new Set(entries.map(enterpriseGroupName))]
	return names.toSorted((a, b) => {
		if (ownName && a === ownName) return -1
		if (ownName && b === ownName) return 1
		return a.localeCompare(b)
	})
}

/**
 * Keeps each enterprise's ENPs together (in chip order) while preserving the existing
 * sort inside a group, so pagination never splits a heading's members out of order.
 */
export function orderByEnterprise<T extends Pick<NotaryDirectoryEntry, "enterpriseName">>(
	entries: T[],
	ownName: string | null
): T[] {
	const order = enterpriseChipOptions(entries, ownName)
	const index = new Map(order.map((name, i) => [name, i]))
	return entries
		.map((entry, position) => ({ entry, position }))
		.toSorted(
			(a, b) =>
				(index.get(enterpriseGroupName(a.entry)) ?? 0) -
					(index.get(enterpriseGroupName(b.entry)) ?? 0) || a.position - b.position
		)
		.map(item => item.entry)
}

export function groupByEnterprise<T extends Pick<NotaryDirectoryEntry, "enterpriseName">>(
	entries: T[]
): { name: string; items: T[] }[] {
	const groups: { name: string; items: T[] }[] = []
	for (const entry of entries) {
		const name = enterpriseGroupName(entry)
		const last = groups[groups.length - 1]
		if (last && last.name === name) last.items.push(entry)
		else groups.push({ name, items: [entry] })
	}
	return groups
}
