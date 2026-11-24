import { db } from "@/common/database/database.client"

import {
	resolveDocumentReviewQuoteNotarialFeePhp,
	sumReviewFileNotarialFees,
} from "./document-review-quote-session-fees"

jest.mock("@repo/db/schema", () => ({
	documentReviewRequestFiles: { reviewRequestId: "reviewRequestId" },
	documentReviewRequests: {
		quoteAppointmentId: "quoteAppointmentId",
		quoteFeePhp: "quoteFeePhp",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

function mockDbChain(rows: unknown[], options?: { limit?: boolean }) {
	if (options?.limit) {
		const limit = jest.fn().mockResolvedValue(rows)
		const where = jest.fn().mockReturnValue({ limit })
		const from = jest.fn().mockReturnValue({ where })
		;(db.select as jest.Mock).mockReturnValueOnce({ from })
		return
	}

	const where = jest.fn().mockResolvedValue(rows)
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
}

describe("sumReviewFileNotarialFees", () => {
	it("sums positive integer fees", () => {
		expect(
			sumReviewFileNotarialFees([{ feePhp: 100 }, { feePhp: 50 }, { feePhp: null }, { feePhp: 0 }])
		).toBe(150)
	})

	it("floors fractional fees", () => {
		expect(sumReviewFileNotarialFees([{ feePhp: 99.9 }])).toBe(99)
	})
})

describe("resolveDocumentReviewQuoteNotarialFeePhp", () => {
	beforeEach(() => {
		;(db.select as jest.Mock).mockReset()
	})

	it("returns 0 when no review is linked", async () => {
		mockDbChain([], { limit: true })
		await expect(resolveDocumentReviewQuoteNotarialFeePhp("apt-1")).resolves.toBe(0)
	})

	it("returns fees from linked review files", async () => {
		mockDbChain([{ id: "review-1", quoteFeePhp: null }], { limit: true })
		mockDbChain([{ feePhp: 100 }, { feePhp: 25 }])
		await expect(resolveDocumentReviewQuoteNotarialFeePhp("apt-1")).resolves.toBe(125)
	})

	it("does not add a stored consultation quote on top of priced files", async () => {
		mockDbChain([{ id: "consultation-1", quoteFeePhp: 100 }], { limit: true })
		mockDbChain([{ feePhp: 0 }, { feePhp: 100 }])
		await expect(resolveDocumentReviewQuoteNotarialFeePhp("apt-1")).resolves.toBe(100)
	})

	it("falls back to quoteFeePhp when there are no file fees", async () => {
		mockDbChain([{ id: "review-1", quoteFeePhp: 750 }], { limit: true })
		mockDbChain([])
		await expect(resolveDocumentReviewQuoteNotarialFeePhp("apt-1")).resolves.toBe(750)
	})
})
