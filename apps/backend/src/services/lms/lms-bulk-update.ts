/** QLearn `POST /integration/users/bulk-update` accepts at most 500 users per call. */
export const LMS_BULK_UPDATE_MAX = 500 as const

export function chunkForLmsBulkUpdate<T>(
	items: readonly T[],
	size: number = LMS_BULK_UPDATE_MAX
): T[][] {
	const chunkSize = Math.max(
		1,
		Math.min(LMS_BULK_UPDATE_MAX, Math.floor(size) || LMS_BULK_UPDATE_MAX)
	)
	const out: T[][] = []
	for (let i = 0; i < items.length; i += chunkSize) {
		out.push(items.slice(i, i + chunkSize))
	}
	return out
}
