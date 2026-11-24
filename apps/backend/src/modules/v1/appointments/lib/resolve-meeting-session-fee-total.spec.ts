import { db } from "@/common/database/database.client"

import { resolveMeetingSessionFeeTotal } from "./resolve-meeting-session-fee-total"

const resolveDocumentReviewQuoteNotarialFeePhp = jest.fn()

jest.mock("@repo/db/schema", () => ({
	appointmentDocuments: {
		appointmentId: "appointmentId",
		feePhp: "feePhp",
		fileObjectId: "fileObjectId",
	},
	fileObjects: { id: "id", purpose: "purpose", deletedAt: "deletedAt" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("./document-review-quote-session-fees", () => ({
	resolveDocumentReviewQuoteNotarialFeePhp: (...args: unknown[]) =>
		resolveDocumentReviewQuoteNotarialFeePhp(...args),
}))

function mockAttachmentFees(rows: unknown[]) {
	const where = jest.fn().mockResolvedValue(rows)
	const innerJoin = jest.fn().mockReturnValue({ where })
	const from = jest.fn().mockReturnValue({ innerJoin })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
}

describe("resolveMeetingSessionFeeTotal", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		resolveDocumentReviewQuoteNotarialFeePhp.mockResolvedValue(0)
	})

	it("sums positive attachment fees and floors fractions", async () => {
		mockAttachmentFees([{ feePhp: 100 }, { feePhp: 25.9 }, { feePhp: 0 }, { feePhp: null }])

		await expect(resolveMeetingSessionFeeTotal("apt-1")).resolves.toBe(125)
		expect(resolveDocumentReviewQuoteNotarialFeePhp).not.toHaveBeenCalled()
	})

	it("falls back to document-review quote fees when attachment total is 0", async () => {
		mockAttachmentFees([{ feePhp: 0 }, { feePhp: null }])
		resolveDocumentReviewQuoteNotarialFeePhp.mockResolvedValue(80)

		await expect(resolveMeetingSessionFeeTotal("apt-1")).resolves.toBe(80)
		expect(resolveDocumentReviewQuoteNotarialFeePhp).toHaveBeenCalledWith("apt-1")
	})

	it("does not add the linked quote again to consultation document fees", async () => {
		mockAttachmentFees([{ feePhp: 0 }, { feePhp: 100 }])
		resolveDocumentReviewQuoteNotarialFeePhp.mockResolvedValue(100)
		await expect(resolveMeetingSessionFeeTotal("consultation-1")).resolves.toBe(100)
		expect(resolveDocumentReviewQuoteNotarialFeePhp).not.toHaveBeenCalled()
	})

	it("falls back when there are no attachment rows", async () => {
		mockAttachmentFees([])
		resolveDocumentReviewQuoteNotarialFeePhp.mockResolvedValue(42)

		await expect(resolveMeetingSessionFeeTotal("apt-1")).resolves.toBe(42)
	})
})
