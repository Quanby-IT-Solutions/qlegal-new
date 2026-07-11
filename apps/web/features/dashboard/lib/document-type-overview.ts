import type { EnpDocumentTypeOverview } from "@repo/contracts"

export interface DocumentTypeOverviewChartItem {
	key: string
	label: string
	value: number
	color: string
}

export function mapDocumentTypeOverviewChartData(
	overview: EnpDocumentTypeOverview | undefined,
	colors: readonly string[]
): { data: DocumentTypeOverviewChartItem[]; total: number } {
	if (!overview) {
		return { data: [], total: 0 }
	}

	return {
		data: overview.items.map((item, index) => ({
			...item,
			color: colors[index] ?? colors[0] ?? "#8b5cf6",
		})),
		total: overview.total,
	}
}
