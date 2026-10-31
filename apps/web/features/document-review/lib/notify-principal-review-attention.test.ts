import { describe, expect, it } from "vitest"

import { principalReviewAttentionCopy } from "./notify-principal-review-attention"

describe("principalReviewAttentionCopy", () => {
	it("tells the client the notary's approval is final and a quote is next", () => {
		expect(principalReviewAttentionCopy("enp_decision", "Deed of sale")).toEqual({
			title: "Notary approved your upload",
			description: "Deed of sale was approved. The notary will send a quote next.",
		})
		expect(principalReviewAttentionCopy("enp_decision", "  ")).toEqual({
			title: "Notary approved your upload",
			description: "A notary approved your upload. They will send a quote next.",
		})
	})
})
