import { describe, expect, it } from "vitest"

import { findSalesSupportPeer, SALES_SUPPORT_TAG } from "./support-peer-display"

describe("findSalesSupportPeer", () => {
	it("selects the first Sales support peer", () => {
		const peer = findSalesSupportPeer([
			{
				id: "tech-1",
				name: "Tech",
				email: "tech@example.com",
				isVerified: true,
				existingConversationId: null,
				supportTag: "Tech issues",
			},
			{
				id: "sales-1",
				name: "Sales",
				email: "sales@example.com",
				isVerified: true,
				existingConversationId: "conversation-1",
				supportTag: SALES_SUPPORT_TAG,
			},
		])

		expect(peer?.id).toBe("sales-1")
	})

	it("returns null when sales support is not available", () => {
		expect(
			findSalesSupportPeer([
				{
					id: "legal-1",
					name: "Legal",
					email: "legal@example.com",
					isVerified: true,
					existingConversationId: null,
					supportTag: "Legal / notarial issues",
				},
			])
		).toBeNull()
	})
})
