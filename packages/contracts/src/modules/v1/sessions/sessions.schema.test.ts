import { describe, expect, it } from "vitest"

import { ListMeetingDocumentSignersInputSchema } from "./sessions.schema"

describe("ListMeetingDocumentSignersInputSchema", () => {
	it("accepts boolean awaitDoconchainSync", () => {
		expect(
			ListMeetingDocumentSignersInputSchema.safeParse({
				meetingId: "apt-1",
				documentId: "file-1",
				awaitDoconchainSync: true,
			}).success
		).toBe(true)
	})

	it("coerces GET query-string awaitDoconchainSync=true", () => {
		const parsed = ListMeetingDocumentSignersInputSchema.safeParse({
			meetingId: "apt-1",
			documentId: "file-1",
			awaitDoconchainSync: "true",
		})
		expect(parsed.success).toBe(true)
		if (parsed.success) {
			expect(parsed.data.awaitDoconchainSync).toBe(true)
		}
	})
})
