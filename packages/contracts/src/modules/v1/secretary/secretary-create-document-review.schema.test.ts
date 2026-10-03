import { describe, expect, it } from "vitest"

import { CreateSecretaryDocumentReviewInputSchema } from "./secretary.schema.js"

describe("CreateSecretaryDocumentReviewInputSchema", () => {
	it("requires client, ENP, and at least one document for notarization", () => {
		const parsed = CreateSecretaryDocumentReviewInputSchema.safeParse({
			clientUserId: "client-1",
			enpId: "enp-1",
			title: "Deed of Absolute Sale",
			sessionMode: "remote",
			documents: [{ fileObjectId: "file-1", displayName: "deed.pdf" }],
		})
		expect(parsed.success).toBe(true)
	})

	it("rejects notarization without documents", () => {
		const parsed = CreateSecretaryDocumentReviewInputSchema.safeParse({
			clientUserId: "client-1",
			enpId: "enp-1",
			title: "Empty",
			sessionMode: "remote",
			documents: [],
		})
		expect(parsed.success).toBe(false)
	})

	it("rejects missing clientUserId", () => {
		const parsed = CreateSecretaryDocumentReviewInputSchema.safeParse({
			enpId: "enp-1",
			title: "Deed",
			sessionMode: "remote",
			documents: [{ fileObjectId: "file-1" }],
		})
		expect(parsed.success).toBe(false)
	})

	it("accepts queued signer admission for firm REN setup", () => {
		const parsed = CreateSecretaryDocumentReviewInputSchema.safeParse({
			clientUserId: "client-1",
			enpId: "enp-1",
			title: "Deed of Absolute Sale",
			sessionMode: "remote",
			signerAdmissionMode: "queued_1to1",
			documents: [{ fileObjectId: "file-1", displayName: "deed.pdf" }],
		})
		expect(parsed.success).toBe(true)
		if (parsed.success) {
			expect(parsed.data.signerAdmissionMode).toBe("queued_1to1")
		}
	})
})
