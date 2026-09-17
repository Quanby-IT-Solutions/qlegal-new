import { db } from "@/common/database/database.client"

import { tryFinalizeDocumentReviewAfterQuotePayment } from "./finalize-document-review-quote-payment"

jest.mock("@repo/contracts", () => ({
	areSignerSchedulesShared: (slots: { scheduledAt: string }[]) => {
		if (slots.length === 0) return true
		const first = slots[0]!.scheduledAt.slice(0, 16)
		return slots.every(slot => slot.scheduledAt.slice(0, 16) === first)
	},
	nonEnpSessionSignerSlots: (slots: { role: string; scheduledAt: string }[]) =>
		slots.filter(slot => slot.role !== "enp"),
	rolesFromSessionSignerSlots: (slots: { role: string }[]) => slots.map(slot => slot.role),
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
	defaultSessionSignerRoles: () => ["enp", "principal"],
	sessionSignerSlotsFromRoles: (roles: string[], scheduledAt: string) =>
		roles.map(role => ({ role, scheduledAt })),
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
	appointments: {
		id: "appointments.id",
		status: "appointments.status",
		parentAppointmentId: "appointments.parentAppointmentId",
	},
	appointmentDocuments: { appointmentId: "appointmentDocuments.appointmentId" },
	documentReviewRequests: {
		id: "documentReviewRequests.id",
		quoteAppointmentId: "documentReviewRequests.quoteAppointmentId",
		status: "documentReviewRequests.status",
	},
}))

const createChildrenMock = jest.fn()
jest.mock("./create-ren-child-meetings-for-split-schedules", () => ({
	createRenChildMeetingsForSplitSchedules: (...args: unknown[]) => createChildrenMock(...args),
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
		title: "Affidavit",
		note: null,
		sessionMode: "remote",
		quoteProposedSlots: [],
		quoteScheduledAt: null,
		quoteDurationMinutes: 60,
		sessionSignerSlots: null,
		sessionSignerRoles: null,
		notarizationType: "acknowledgment",
		appointmentPurpose: "notarization",
		clientRecordingRequested: false,
		enpRecordingRequested: false,
		quoteNotes: null,
		...overrides,
	}
}

describe("tryFinalizeDocumentReviewAfterQuotePayment", () => {
	const emitUpdated = jest.fn()

	beforeEach(() => {
		jest.clearAllMocks()
		createChildrenMock.mockResolvedValue([])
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
		mockSelectLimit([{ status: "pending", scheduledAt: new Date(), durationMinutes: 60 }])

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

	it("approves a remote shared-schedule quote and sets canStart from the window", async () => {
		const locked = new Date("2030-03-15T14:00:00.000Z")
		const now = new Date("2030-03-01T12:00:00.000Z")
		jest.useFakeTimers()
		jest.setSystemTime(now)

		const shared = locked.toISOString()
		mockSelectLimit([
			createReview({
				quoteScheduledAt: locked,
				sessionSignerSlots: [
					{ role: "enp", scheduledAt: shared },
					{ role: "principal", scheduledAt: shared },
				],
			}),
		])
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
		expect(createChildrenMock).not.toHaveBeenCalled()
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

	it("creates child meetings when signer schedules differ and keeps parent canStart false", async () => {
		const now = new Date("2030-03-01T12:00:00.000Z")
		jest.useFakeTimers()
		jest.setSystemTime(now)
		const clientAt = "2030-09-10T08:00:00.000Z"
		const witnessAt = "2030-09-12T08:00:00.000Z"
		createChildrenMock.mockResolvedValue(["child-1", "child-2"])
		const bootstrap = jest.fn().mockResolvedValue(undefined)

		mockSelectLimit([
			createReview({
				quoteScheduledAt: new Date(clientAt),
				sessionSignerSlots: [
					{ role: "enp", scheduledAt: clientAt },
					{ role: "principal", scheduledAt: clientAt },
					{ role: "witness", scheduledAt: witnessAt },
				],
			}),
		])
		mockSelectLimit([{ status: "confirmed", scheduledAt: new Date(clientAt), durationMinutes: 60 }])
		const appointmentUpdate = mockUpdateWhere()
		mockUpdateWhere()

		await expect(
			tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated, {
				bootstrapQuicksignMeetings: bootstrap,
			})
		).resolves.toBe(true)

		expect(appointmentUpdate.set).toHaveBeenCalledWith(
			expect.objectContaining({
				canStart: false,
			})
		)
		expect(createChildrenMock).toHaveBeenCalledWith(
			expect.objectContaining({
				parentAppointmentId: "apt-1",
			})
		)
		expect(bootstrap).toHaveBeenCalledWith({
			reviewId: "review-1",
			parentAppointmentId: "apt-1",
			childAppointmentIds: ["child-1", "child-2"],
			shouldSplit: true,
		})
		jest.useRealTimers()
	})

	it("uses the signer schedule when quoteScheduledAt is missing", async () => {
		const now = new Date("2030-09-01T02:00:00.000Z")
		const signerSchedule = new Date("2030-09-10T02:00:00.000Z")
		jest.useFakeTimers()
		jest.setSystemTime(now)

		mockSelectLimit([
			createReview({
				quoteScheduledAt: null,
				sessionSignerSlots: [
					{ role: "enp", scheduledAt: signerSchedule.toISOString() },
					{ role: "principal", scheduledAt: signerSchedule.toISOString() },
				],
			}),
		])
		mockSelectLimit([{ status: "confirmed", scheduledAt: now, durationMinutes: 60 }])
		const appointmentUpdate = mockUpdateWhere()
		mockUpdateWhere()

		await tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)

		expect(appointmentUpdate.set).toHaveBeenCalledWith(
			expect.objectContaining({
				scheduledAt: signerSchedule,
				canStart: false,
			})
		)
		jest.useRealTimers()
	})

	it("approves a hybrid quote after confirmed payment", async () => {
		const scheduledAt = new Date("2030-03-15T14:00:00.000Z")
		mockSelectLimit([
			createReview({
				sessionMode: "hybrid",
				quoteScheduledAt: scheduledAt,
				sessionSignerSlots: [
					{ role: "enp", scheduledAt: scheduledAt.toISOString() },
					{ role: "principal", scheduledAt: scheduledAt.toISOString() },
				],
			}),
		])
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
