import { chunkForLmsBulkUpdate, LMS_BULK_UPDATE_MAX } from "./lms-bulk-update"

describe("chunkForLmsBulkUpdate", () => {
	it("defaults to max 500 per chunk", () => {
		const items = Array.from({ length: 501 }, (_, i) => i)
		const chunks = chunkForLmsBulkUpdate(items)
		expect(chunks).toHaveLength(2)
		expect(chunks[0]).toHaveLength(LMS_BULK_UPDATE_MAX)
		expect(chunks[1]).toHaveLength(1)
	})

	it("respects a smaller chunk size", () => {
		expect(chunkForLmsBulkUpdate([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
	})
})
