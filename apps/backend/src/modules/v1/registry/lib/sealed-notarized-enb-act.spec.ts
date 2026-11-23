import {
	hasSealedNotarizedEvidence,
	isSealedNotarizedDocumentUrl,
	sealedActCompletionPromotion,
} from "./sealed-notarized-enb-act"

describe("sealed-notarized-enb-act", () => {
	describe("isSealedNotarizedDocumentUrl", () => {
		it("accepts DocOnChain completed PDF URLs", () => {
			expect(
				isSealedNotarizedDocumentUrl(
					"https://pcdn.doconchain.com/users-v2/x/projects/y/file-DocumentCompleted.pdf"
				)
			).toBe(true)
		})

		it("rejects empty and DTO placeholder URLs", () => {
			expect(isSealedNotarizedDocumentUrl(null)).toBe(false)
			expect(isSealedNotarizedDocumentUrl("")).toBe(false)
			expect(isSealedNotarizedDocumentUrl("https://files.qlegal.invalid/file-1")).toBe(false)
		})
	})

	describe("hasSealedNotarizedEvidence", () => {
		it("is true when a sealed document URL is present", () => {
			expect(
				hasSealedNotarizedEvidence({
					completionStatus: "incomplete",
					documentUrl: "https://cdn.example/DocumentCompleted.pdf",
				})
			).toBe(true)
		})

		it("is false without a sealed URL", () => {
			expect(
				hasSealedNotarizedEvidence({
					completionStatus: "incomplete",
					documentUrl: null,
				})
			).toBe(false)
		})
	})

	describe("sealedActCompletionPromotion", () => {
		it("promotes sealed incomplete acts to completed", () => {
			expect(
				sealedActCompletionPromotion({
					completionStatus: "incomplete",
					documentUrl: "https://cdn.example/DocumentCompleted.pdf",
				})
			).toEqual({
				completionStatus: "completed",
				incompleteReason: null,
				incompleteCircumstances: null,
			})
		})

		it("does not promote void, already-completed, or unsealed acts", () => {
			expect(
				sealedActCompletionPromotion({
					completionStatus: "void",
					documentUrl: "https://cdn.example/DocumentCompleted.pdf",
				})
			).toBeNull()
			expect(
				sealedActCompletionPromotion({
					completionStatus: "completed",
					documentUrl: "https://cdn.example/DocumentCompleted.pdf",
				})
			).toBeNull()
			expect(
				sealedActCompletionPromotion({
					completionStatus: "incomplete",
					documentUrl: null,
				})
			).toBeNull()
		})
	})
})
