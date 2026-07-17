import { endOfDay, isWithinInterval, startOfDay, subDays } from "date-fns"

export type DocumentReviewDateFilter = "all" | "today" | "yesterday" | "week"

export const DOCUMENT_REVIEW_DATE_FILTERS: { key: DocumentReviewDateFilter; label: string }[] = [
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
