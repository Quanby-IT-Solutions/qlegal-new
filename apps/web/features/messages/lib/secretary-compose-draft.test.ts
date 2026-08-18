import { afterEach, describe, expect, it } from "vitest"

import {
	clearSecretaryComposeDraft,
	readSecretaryComposeDraft,
	writeSecretaryComposeDraft,
} from "./secretary-compose-draft"

const sampleAttachment = {
	fileObjectId: "file-1",
	displayName: "deed.pdf",
	enpName: "Jane ENP",
	sourceKind: "uploads" as const,
	sourceLabel: "Deed of sale",
	status: "Awaiting review",
	notarizationType: "acknowledgment",
	sessionMode: "remote",
}

describe("secretary compose draft", () => {
	afterEach(() => {
		window.sessionStorage.clear()
	})

	it("round-trips a valid draft with ENP and request details", () => {
		writeSecretaryComposeDraft({
			conversationId: "conv-1",
			sourceLabel: "Deed of sale",
			attachments: [sampleAttachment],
		})

		expect(readSecretaryComposeDraft()).toEqual({
			conversationId: "conv-1",
			sourceLabel: "Deed of sale",
			attachments: [sampleAttachment],
		})
	})

	it("rejects drafts that are missing ENP source details", () => {
		window.sessionStorage.setItem(
			"qlegal.secretary.compose-draft",
			JSON.stringify({
				conversationId: "conv-1",
				sourceLabel: "Deed of sale",
				attachments: [{ fileObjectId: "file-1", displayName: "deed.pdf" }],
			})
		)

		expect(readSecretaryComposeDraft()).toBeNull()
	})

	it("clears only the matching conversation", () => {
		writeSecretaryComposeDraft({
			conversationId: "conv-1",
			sourceLabel: "Review",
			attachments: [sampleAttachment],
		})

		clearSecretaryComposeDraft("conv-other")
		expect(readSecretaryComposeDraft()?.conversationId).toBe("conv-1")

		clearSecretaryComposeDraft("conv-1")
		expect(readSecretaryComposeDraft()).toBeNull()
	})
})
