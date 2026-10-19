import {
	endOfDay,
	format,
	isSameDay,
	isSameYear,
	isWithinInterval,
	startOfDay,
	subDays,
} from "date-fns"

export type DocumentReviewDatePreset = "all" | "today" | "yesterday" | "week"

/** One day the notary picked, or every day from `from` to `to` inclusive. */
export type DocumentReviewDateRange = { from: Date; to: Date }

export type DocumentReviewDateFilter = DocumentReviewDatePreset | DocumentReviewDateRange

export function isDocumentReviewDateRange(
	filter: DocumentReviewDateFilter
): filter is DocumentReviewDateRange {
	return typeof filter === "object"
}

/** "Oct 12" for one day, "Oct 3 – Oct 10" for a span; the year only when it isn't this one. */
export function formatDocumentReviewDateRange(range: DocumentReviewDateRange): string {
	const now = new Date()
	const label = (date: Date) => format(date, isSameYear(date, now) ? "MMM d" : "MMM d, yyyy")
	if (isSameDay(range.from, range.to)) return label(range.from)
	return `${label(range.from)} – ${label(range.to)}`
}

export const DOCUMENT_REVIEW_DATE_FILTERS: { key: DocumentReviewDatePreset; label: string }[] = [
	{ key: "all", label: "All time" },
	{ key: "today", label: "Today" },
	{ key: "yesterday", label: "Yesterday" },
	{ key: "week", label: "Past week" },
]

export function matchesDocumentReviewDateFilter(
	createdAt: string | Date,
	filter: DocumentReviewDateFilter
): boolean {
	if (filter === "all") return true

	const date = typeof createdAt === "string" ? new Date(createdAt) : createdAt
	if (Number.isNaN(date.getTime())) return false

	if (isDocumentReviewDateRange(filter)) {
		const [first, last] =
			filter.from <= filter.to ? [filter.from, filter.to] : [filter.to, filter.from]
		return isWithinInterval(date, { start: startOfDay(first), end: endOfDay(last) })
	}

	const now = new Date()

	switch (filter) {
		case "today":
			return isWithinInterval(date, { start: startOfDay(now), end: endOfDay(now) })
		case "yesterday": {
			const yesterday = subDays(now, 1)
			return isWithinInterval(date, {
				start: startOfDay(yesterday),
				end: endOfDay(yesterday),
			})
		}
		case "week":
			return isWithinInterval(date, {
				start: startOfDay(subDays(now, 6)),
				end: endOfDay(now),
			})
	}
}
