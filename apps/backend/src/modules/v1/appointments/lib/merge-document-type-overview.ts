import type { EnpDocumentTypeOverview } from "@repo/contracts"

export function mergeDocumentTypeOverviews(
	primary: EnpDocumentTypeOverview,
	secondary: EnpDocumentTypeOverview,
	limit = 5
): EnpDocumentTypeOverview {
	const counts = new Map<string, { label: string; value: number }>()

	for (const source of [primary, secondary]) {
		for (const item of source.items) {
			const current = counts.get(item.key)
			counts.set(item.key, {
				label: current?.label ?? item.label,
				value: (current?.value ?? 0) + item.value,
			})
		}
	}

	const items = [...counts.entries()]
		.map(([key, item]) => ({ key, label: item.label, value: item.value }))
		.sort((left, right) => right.value - left.value || left.label.localeCompare(right.label))
		.slice(0, limit)

	const total = [...counts.values()].reduce((sum, item) => sum + item.value, 0)

	return { items, total }
}
