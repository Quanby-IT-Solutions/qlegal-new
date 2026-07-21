import { db } from "@/common/database/database.client"

import { tryFinalizeDocumentReviewAfterQuotePayment } from "./finalize-document-review-quote-payment"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
			this.code = code
		}
	},
}))

jest.mock("@repo/db/schema", () => ({
	appointments: { id: "appointments.id", status: "appointments.status" },
	documentReviewRequests: {
		id: "documentReviewRequests.id",
		quoteAppointmentId: "documentReviewRequests.quoteAppointmentId",
		status: "documentReviewRequests.status",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
	},
}))

jest.mock("drizzle-orm", () => ({
	and: (...args: unknown[]) => ({ and: args }),
	eq: (a: unknown, b: unknown) => ({ eq: [a, b] }),
}))

function mockSelectLimit(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
	return { from, where, limit }
}

function mockUpdateWhere() {
	const where = jest.fn().mockResolvedValue(undefined)
	const set = jest.fn().mockReturnValue({ where })
	;(db.update as jest.Mock).mockReturnValueOnce({ set })
	return { set, where }
}

function createReview(overrides?: Record<string, unknown>) {
	return {
		id: "review-1",
		clientUserId: "client-1",
		enpUserId: "enp-1",
		sessionMode: "remote",
		quoteProposedSlots: ["2030-01-01T10:00:00.000Z"],
		quoteScheduledAt: null,
		...overrides,
	}
}

describe("tryFinalizeDocumentReviewAfterQuotePayment", () => {
	const emitUpdated = jest.fn()

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns false when no quote_sent review is linked to the appointment", async () => {
		mockSelectLimit([])

		await expect(tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)).resolves.toBe(
			false
		)
		expect(emitUpdated).not.toHaveBeenCalled()
		expect(db.update).not.toHaveBeenCalled()
	})

	it("returns false when the appointment is missing or not confirmed", async () => {
		mockSelectLimit([createReview()])
		mockSelectLimit([{ status: "pending" }])

		await expect(tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)).resolves.toBe(
			false
		)
		expect(emitUpdated).not.toHaveBeenCalled()
	})

	it("returns false for non-remote session modes", async () => {
		mockSelectLimit([createReview({ sessionMode: "in_person" })])
		mockSelectLimit([{ status: "confirmed" }])

		await expect(tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)).resolves.toBe(
			false
		)
		expect(emitUpdated).not.toHaveBeenCalled()
	})

	it("returns false for multi-slot quotes without a locked quoteScheduledAt", async () => {
		mockSelectLimit([
			createReview({
				quoteProposedSlots: ["2030-01-01T10:00:00.000Z", "2030-01-02T10:00:00.000Z"],
				quoteScheduledAt: null,
			}),
		])
		mockSelectLimit([{ status: "confirmed" }])

		await expect(tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)).resolves.toBe(
			false
		)
		expect(emitUpdated).not.toHaveBeenCalled()
	})

	it("approves a single-slot remote quote after confirmed payment", async () => {
		mockSelectLimit([createReview()])
		mockSelectLimit([{ status: "confirmed" }])
		const reviewUpdate = mockUpdateWhere()

		await expect(tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)).resolves.toBe(
			true
		)

		expect(db.update).toHaveBeenCalledTimes(1)
		expect(reviewUpdate.set).toHaveBeenCalledWith(
			expect.objectContaining({
				status: "approved",
				approvedPath: "meeting",
				approvedAppointmentId: "apt-1",
			})
		)
		expect(emitUpdated).toHaveBeenCalledWith("client-1", "enp-1", {
			reviewRequestId: "review-1",
			status: "approved",
			appointmentId: "apt-1",
		})
	})

	it("locks scheduledAt from quoteScheduledAt before approving multi-slot quotes", async () => {
		const locked = new Date("2030-03-15T14:00:00.000Z")
		mockSelectLimit([
			createReview({
				quoteProposedSlots: ["2030-01-01T10:00:00.000Z", "2030-01-02T10:00:00.000Z"],
				quoteScheduledAt: locked,
			}),
		])
		mockSelectLimit([{ status: "confirmed" }])
		const appointmentUpdate = mockUpdateWhere()
		const reviewUpdate = mockUpdateWhere()

		await expect(tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)).resolves.toBe(
			true
		)

		expect(db.update).toHaveBeenCalledTimes(2)
		expect(appointmentUpdate.set).toHaveBeenCalledWith(
			expect.objectContaining({ scheduledAt: locked })
		)
		expect(reviewUpdate.set).toHaveBeenCalledWith(
			expect.objectContaining({ status: "approved", approvedAppointmentId: "apt-1" })
		)
		expect(emitUpdated).toHaveBeenCalled()
	})

	it("returns false when the appointment row is missing", async () => {
		mockSelectLimit([createReview()])
		mockSelectLimit([])

		await expect(tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)).resolves.toBe(
			false
		)
	})
})
