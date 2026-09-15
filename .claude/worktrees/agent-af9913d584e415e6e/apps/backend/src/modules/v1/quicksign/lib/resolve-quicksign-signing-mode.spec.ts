import {
	presignedRequiresEnpDoconchainSigning,
	resolveQuicksignSigningModeFromReview,
} from "./resolve-quicksign-signing-mode"

describe("presignedRequiresEnpDoconchainSigning", () => {
	it("returns true when pre-signed with DC project and plot complete", () => {
		expect(
			presignedRequiresEnpDoconchainSigning({
				signingMode: "pre_signed",
				doconchainProjectUuid: "uuid-123",
				plotCompletedAt: new Date(),
			})
		).toBe(true)
	})

	it("returns false for archive-only pre-signed without plot", () => {
		expect(
			presignedRequiresEnpDoconchainSigning({
				signingMode: "pre_signed",
				doconchainProjectUuid: null,
				plotCompletedAt: null,
			})
		).toBe(false)
	})

	it("returns false for live signing", () => {
		expect(
			presignedRequiresEnpDoconchainSigning({
				signingMode: "live",
				doconchainProjectUuid: "uuid-123",
				plotCompletedAt: new Date(),
			})
		).toBe(false)
	})
})

describe("resolveQuicksignSigningModeFromReview", () => {
	it("keeps pre_signed for acknowledgment review uploads", () => {
		expect(resolveQuicksignSigningModeFromReview("pre_signed", "acknowledgment")).toBe("pre_signed")
	})
})
