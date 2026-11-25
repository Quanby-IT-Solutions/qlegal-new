import { describe, expect, it } from "vitest"

import { dmReplyPreviewText } from "./dm-reply-preview"

describe("dmReplyPreviewText", () => {
	it("uses the one deleted copy when the original is unavailable (T-013 §5.2)", () => {
		expect(
			dmReplyPreviewText({
				id: "missing",
				senderId: "",
				senderName: "Unknown",
				type: "text",
				content: "",
				fileUrl: null,
				isDeletedForEveryone: false,
				unavailable: true,
			})
		).toBe("Original message was deleted")
	})

	it("labels deleted and attachment originals", () => {
		expect(
			dmReplyPreviewText({
				id: "1",
				senderId: "a",
				senderName: "Ada",
				type: "text",
				content: "gone",
				fileUrl: null,
				isDeletedForEveryone: true,
			})
		).toBe("Original message was deleted")

		expect(
			dmReplyPreviewText({
				id: "2",
				senderId: "a",
				senderName: "Ada",
				type: "file",
				content: "Shared a file",
				fileUrl: "https://example.com/a.pdf",
				isDeletedForEveryone: false,
			})
		).toBe("Attachment")
	})

	it("returns text content for ordinary replies", () => {
		expect(
			dmReplyPreviewText({
				id: "3",
				senderId: "a",
				senderName: "Ada",
				type: "text",
				content: "Hello there",
				fileUrl: null,
				isDeletedForEveryone: false,
			})
		).toBe("Hello there")
	})
})
