import { afterEach, describe, expect, it } from "vitest"

import {
	clearSecretaryComposeDraft,
	readSecretaryComposeDraft,
	writeSecretaryComposeDraft,
} from "./secretary-compose-draft"

describe("secretary compose draft", () => {
	afterEach(() => {
		window.sessionStorage.clear()
	})

	it("round-trips a valid draft", () => {
		writeSecretaryComposeDraft({
			conversationId: "conv-1",
			sourceLabel: "Deed of sale",
			attachments: [{ fileObjectId: "file-1", displayName: "deed.pdf" }],
		})

		expect(readSecretaryComposeDraft()).toEqual({
			conversationId: "conv-1",
			sourceLabel: "Deed of sale",
			attachments: [{ fileObjectId: "file-1", displayName: "deed.pdf" }],
		})
	})

	it("clears only the matching conversation", () => {
		writeSecretaryComposeDraft({
			conversationId: "conv-1",
			sourceLabel: "Review",
			attachments: [{ fileObjectId: "file-1", displayName: "deed.pdf" }],
		})

		clearSecretaryComposeDraft("conv-other")
		expect(readSecretaryComposeDraft()?.conversationId).toBe("conv-1")

		clearSecretaryComposeDraft("conv-1")
		expect(readSecretaryComposeDraft()).toBeNull()
	})
})
