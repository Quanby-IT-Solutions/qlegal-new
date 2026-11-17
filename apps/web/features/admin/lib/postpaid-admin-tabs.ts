export const POSTPAID_ADMIN_TABS = ["waive", "reload", "statements"] as const

export type PostpaidAdminTab = (typeof POSTPAID_ADMIN_TABS)[number]

export const DEFAULT_POSTPAID_ADMIN_TAB: PostpaidAdminTab = "waive"

/** Operations Admin sees Waive requests and Statements only (T-008 design §7). */
export const OPERATIONS_ADMIN_POSTPAID_TABS = [
	"waive",
	"statements",
] as const satisfies readonly PostpaidAdminTab[]

/**
 * `?tab=` value → tab; missing, unknown or not-allowed values (e.g. `reload` for Operations Admin)
 * fall back to Waive requests.
 */
export function parsePostpaidAdminTab(
	value: string | string[] | null | undefined,
	allowed: readonly PostpaidAdminTab[] = POSTPAID_ADMIN_TABS
): PostpaidAdminTab {
	const raw = Array.isArray(value) ? value[0] : value
	return (allowed as readonly string[]).includes(raw ?? "")
		? (raw as PostpaidAdminTab)
		: DEFAULT_POSTPAID_ADMIN_TAB
}

export const POSTPAID_ADMIN_PAGE_SIZE = 25

export type PostpaidListPageRange = {
	/** 1-based index of the first row on the page; 0 when empty. */
	from: number
	/** 1-based index of the last row on the page. */
	to: number
	total: number
	pageCount: number
	hasPrev: boolean
	hasNext: boolean
	/** e.g. `Showing 26–50 of 73`. */
	label: string
}

/** Paging math for a 0-based `page` over `total` rows. */
export function postpaidListPageRange(
	page: number,
	total: number,
	pageSize: number = POSTPAID_ADMIN_PAGE_SIZE
): PostpaidListPageRange {
	const safeTotal = Math.max(0, Math.floor(total))
	const pageCount = Math.max(1, Math.ceil(safeTotal / pageSize))
	const current = Math.min(Math.max(0, Math.floor(page)), pageCount - 1)
	const from = safeTotal === 0 ? 0 : current * pageSize + 1
	const to = Math.min(safeTotal, (current + 1) * pageSize)
	return {
		from,
		to,
		total: safeTotal,
		pageCount,
		hasPrev: current > 0,
		hasNext: current + 1 < pageCount,
		label: `Showing ${from}–${to} of ${safeTotal}`,
	}
}
