import type { DocumentReviewLayout } from "./document-review-layout"

/** Three rows in the three-column grid; ten in the list. */
export function documentReviewPageSize(layout: DocumentReviewLayout): number {
	return layout === "grid" ? 9 : 10
}

export function pageCount(total: number, pageSize: number): number {
	return Math.max(1, Math.ceil(total / pageSize))
}

export function clampPage(page: number, total: number, pageSize: number): number {
	return Math.min(Math.max(1, page), pageCount(total, pageSize))
}

export type PageWindowItem = number | "ellipsis-start" | "ellipsis-end"

/**
 * Page numbers to show: always the first and last, the current page and one either side,
 * with an ellipsis standing in for each run that is left out.
 */
export function pageWindow(current: number, totalPages: number): PageWindowItem[] {
	if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1)

	const start = Math.max(2, Math.min(current - 1, totalPages - 4))
	const end = Math.min(totalPages - 1, Math.max(current + 1, 5))

	const items: PageWindowItem[] = [1]
	if (start > 2) items.push("ellipsis-start")
	for (let page = start; page <= end; page++) items.push(page)
	if (end < totalPages - 1) items.push("ellipsis-end")
	items.push(totalPages)
	return items
}
