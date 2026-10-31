import { clampPage, pageCount } from "@/features/document-review/lib/document-review-pagination"

export const AVAILABLE_DOCUMENT_PAGE_SIZES = [10, 25, 50] as const

export type AvailableDocumentPageSize = (typeof AVAILABLE_DOCUMENT_PAGE_SIZES)[number]

export const DEFAULT_AVAILABLE_DOCUMENT_PAGE_SIZE: AvailableDocumentPageSize = 10

export function isAvailableDocumentPageSize(value: number): value is AvailableDocumentPageSize {
	return (AVAILABLE_DOCUMENT_PAGE_SIZES as readonly number[]).includes(value)
}

export function availableDocumentPageCount(total: number, pageSize: number): number {
	return pageCount(total, pageSize > 0 ? pageSize : DEFAULT_AVAILABLE_DOCUMENT_PAGE_SIZE)
}

/** Keeps the current page on a row that still exists after a refresh drops items. */
export function clampAvailableDocumentPage(page: number, total: number, pageSize: number): number {
	return clampPage(page, total, pageSize > 0 ? pageSize : DEFAULT_AVAILABLE_DOCUMENT_PAGE_SIZE)
}

export function sliceAvailableDocumentPage<T>(
	rows: readonly T[],
	page: number,
	pageSize: number
): T[] {
	const size = pageSize > 0 ? pageSize : DEFAULT_AVAILABLE_DOCUMENT_PAGE_SIZE
	const safePage = clampAvailableDocumentPage(page, rows.length, size)
	const start = (safePage - 1) * size
	return rows.slice(start, start + size)
}
