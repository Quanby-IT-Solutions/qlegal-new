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

	it("keeps pre_signed for jurat and the other acts when the ENP chose Signed", () => {
		expect(resolveQuicksignSigningModeFromReview("pre_signed", "jurat")).toBe("pre_signed")
		expect(resolveQuicksignSigningModeFromReview("pre_signed", "copy_certification")).toBe(
			"pre_signed"
		)
		expect(resolveQuicksignSigningModeFromReview("pre_signed", "signature_witnessing")).toBe(
			"pre_signed"
		)
	})

	it("keeps live when the ENP did not choose Signed", () => {
		expect(resolveQuicksignSigningModeFromReview("live", "jurat")).toBe("live")
		expect(resolveQuicksignSigningModeFromReview(null, "acknowledgment")).toBe("live")
	})
})
