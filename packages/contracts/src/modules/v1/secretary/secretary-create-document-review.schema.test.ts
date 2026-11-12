import { describe, expect, it } from "vitest"

import { CreateSecretaryDocumentReviewInputSchema } from "./secretary.schema.js"

const completeDocument = {
	fileObjectId: "file-1",
	displayName: "deed.pdf",
	documentType: "Deed of Absolute Sale",
	phDocumentType: "deed" as const,
	purposeOfNotarization: "Property transfer",
	notarizationType: "acknowledgment" as const,
	signingDetails: {
		mode: "live" as const,
		partyStructure: "individual" as const,
		principalCapacity: "individual" as const,
		parties: [
			{
				partyIndex: 0,
				name: "Maria Santos",
				signingStatus: "to_sign" as const,
				signedAt: null,
				signedLocation: null,
			},
		],
	},
}

describe("CreateSecretaryDocumentReviewInputSchema", () => {
	it("requires client, ENP, and complete document details for notarization", () => {
		const parsed = CreateSecretaryDocumentReviewInputSchema.safeParse({
			clientUserId: "client-1",
			enpId: "enp-1",
			title: "Deed of Absolute Sale",
			sessionMode: "remote",
			documents: [completeDocument],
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

	it("rejects notarization documents that skip document details", () => {
		const parsed = CreateSecretaryDocumentReviewInputSchema.safeParse({
			clientUserId: "client-1",
			enpId: "enp-1",
			title: "Deed of Absolute Sale",
			sessionMode: "remote",
			documents: [{ fileObjectId: "file-1", displayName: "deed.pdf" }],
		})
		expect(parsed.success).toBe(false)
		if (!parsed.success) {
			const paths = parsed.error.issues.map(issue => issue.path.join("."))
			expect(paths.some(path => path.includes("purposeOfNotarization"))).toBe(true)
			expect(paths.some(path => path.includes("notarizationType"))).toBe(true)
			expect(paths.some(path => path.includes("signingDetails"))).toBe(true)
		}
	})

	it("rejects missing clientUserId", () => {
		const parsed = CreateSecretaryDocumentReviewInputSchema.safeParse({
			enpId: "enp-1",
			title: "Deed",
			sessionMode: "remote",
			documents: [completeDocument],
		})
		expect(parsed.success).toBe(false)
	})

	it("rejects queued signer admission for a new booking", () => {
		const parsed = CreateSecretaryDocumentReviewInputSchema.safeParse({
			clientUserId: "client-1",
			enpId: "enp-1",
			title: "Deed of Absolute Sale",
			sessionMode: "remote",
			signerAdmissionMode: "queued_1to1",
			documents: [completeDocument],
		})
		expect(parsed.success).toBe(false)
		if (!parsed.success) {
			expect(parsed.error.issues.some(issue => issue.message.includes("no longer offered"))).toBe(
				true
			)
		}
	})

	it("accepts client Upload a Document metadata on each file", () => {
		const parsed = CreateSecretaryDocumentReviewInputSchema.safeParse({
			clientUserId: "client-1",
			enpId: "enp-1",
			title: "SPA",
			sessionMode: "remote",
			documents: [
				{
					fileObjectId: "file-1",
					displayName: "SPA.pdf",
					documentType: "Powers of Attorney (POAs)",
					phDocumentType: "power_of_attorney",
					purposeOfNotarization: "Bank requirement",
					notarizationType: "oath_affirmation",
					signingDetails: {
						mode: "live",
						partyStructure: "individual",
						principalCapacity: "individual",
						parties: [
							{
								partyIndex: 0,
								name: "Maria Santos",
								signingStatus: "to_sign",
								signedAt: null,
								signedLocation: null,
							},
						],
					},
				},
			],
		})
		expect(parsed.success).toBe(true)
	})
})
