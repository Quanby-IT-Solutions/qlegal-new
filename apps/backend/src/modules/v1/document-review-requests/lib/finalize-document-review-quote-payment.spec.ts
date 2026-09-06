import { db } from "@/common/database/database.client"

import { tryFinalizeDocumentReviewAfterQuotePayment } from "./finalize-document-review-quote-payment"

jest.mock("@repo/contracts", () => ({
	earliestSessionSignerScheduledAt: (slots: { scheduledAt: string }[]) => {
		if (!slots.length) return null
		let earliest = slots[0]!
		for (const slot of slots) {
			if (new Date(slot.scheduledAt).getTime() < new Date(earliest.scheduledAt).getTime()) {
				earliest = slot
			}
		}
		return earliest.scheduledAt
	},
}))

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

jest.mock("@/config/env.config", () => ({
	env: { APPOINTMENT_SESSION_LEAD_MINUTES: 15 },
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
		quoteProposedSlots: [],
		quoteScheduledAt: null,
		quoteDurationMinutes: 60,
		sessionSignerSlots: null,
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

	it("returns false for in-person session modes", async () => {
		mockSelectLimit([createReview({ sessionMode: "in_person" })])
		mockSelectLimit([{ status: "confirmed", scheduledAt: new Date(), durationMinutes: 60 }])

		await expect(tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)).resolves.toBe(
			false
		)
		expect(emitUpdated).not.toHaveBeenCalled()
	})

	it("approves a remote quote and keeps future schedules closed for start", async () => {
		const locked = new Date("2030-03-15T14:00:00.000Z")
		const now = new Date("2030-03-01T12:00:00.000Z")
		jest.useFakeTimers()
		jest.setSystemTime(now)

		mockSelectLimit([createReview({ quoteScheduledAt: locked })])
		mockSelectLimit([{ status: "confirmed", scheduledAt: locked, durationMinutes: 60 }])
		const appointmentUpdate = mockUpdateWhere()
		const reviewUpdate = mockUpdateWhere()

		await expect(tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)).resolves.toBe(
			true
		)

		expect(appointmentUpdate.set).toHaveBeenCalledWith(
			expect.objectContaining({
				scheduledAt: locked,
				canStart: false,
			})
		)
		expect(reviewUpdate.set).toHaveBeenCalledWith(
			expect.objectContaining({
				status: "approved",
				approvedPath: "meeting",
				approvedAppointmentId: "apt-1",
				quoteScheduledAt: locked,
			})
		)
		expect(emitUpdated).toHaveBeenCalledWith("client-1", "enp-1", {
			reviewRequestId: "review-1",
			status: "approved",
			appointmentId: "apt-1",
		})
		jest.useRealTimers()
	})

	it("prefers signer slot schedule over a missing quoteScheduledAt", async () => {
		const slotAt = new Date("2030-09-10T02:00:00.000Z")
		const now = new Date("2030-09-01T02:00:00.000Z")
		jest.useFakeTimers()
		jest.setSystemTime(now)

		mockSelectLimit([
			createReview({
				quoteScheduledAt: null,
				sessionSignerSlots: [
					{ role: "enp", scheduledAt: slotAt.toISOString() },
					{ role: "principal", scheduledAt: slotAt.toISOString() },
				],
			}),
		])
		mockSelectLimit([{ status: "confirmed", scheduledAt: now, durationMinutes: 60 }])
		const appointmentUpdate = mockUpdateWhere()
		mockUpdateWhere()

		await tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)

		expect(appointmentUpdate.set).toHaveBeenCalledWith(
			expect.objectContaining({
				scheduledAt: slotAt,
				canStart: false,
			})
		)
		jest.useRealTimers()
	})

	it("approves a hybrid quote after confirmed payment", async () => {
		const scheduledAt = new Date("2030-03-15T14:00:00.000Z")
		mockSelectLimit([createReview({ sessionMode: "hybrid", quoteScheduledAt: scheduledAt })])
		mockSelectLimit([{ status: "confirmed", scheduledAt, durationMinutes: 60 }])
		mockUpdateWhere()
		mockUpdateWhere()

		await expect(tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)).resolves.toBe(
			true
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
