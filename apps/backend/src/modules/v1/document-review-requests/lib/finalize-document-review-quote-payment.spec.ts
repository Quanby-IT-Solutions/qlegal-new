import { db } from "@/common/database/database.client"

import { reviewRowRequiresCtcDecision } from "./ctc-decision"
import { tryFinalizeDocumentReviewAfterQuotePayment } from "./finalize-document-review-quote-payment"

jest.mock("./ctc-decision", () => ({
	ctcApprovalGranted: (row: { ctcDecision?: string | null }) => row.ctcDecision === "approved",
	reviewRowRequiresCtcDecision: jest.fn().mockResolvedValue(false),
}))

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
	appointmentDocuments: {
		appointmentId: "appointmentDocuments.appointmentId",
		fileObjectId: "appointmentDocuments.fileObjectId",
		displayName: "appointmentDocuments.displayName",
		createdAt: "appointmentDocuments.createdAt",
	},
	documentReviewRequestFiles: {
		reviewRequestId: "documentReviewRequestFiles.reviewRequestId",
		fileObjectId: "documentReviewRequestFiles.fileObjectId",
		displayName: "documentReviewRequestFiles.displayName",
		sortOrder: "documentReviewRequestFiles.sortOrder",
		createdAt: "documentReviewRequestFiles.createdAt",
		sessionSignerSlots: "documentReviewRequestFiles.sessionSignerSlots",
		sessionSignerRoles: "documentReviewRequestFiles.sessionSignerRoles",
		expectedSessionSignerCount: "documentReviewRequestFiles.expectedSessionSignerCount",
	},
	documentReviewRequests: {
		id: "documentReviewRequests.id",
		quoteAppointmentId: "documentReviewRequests.quoteAppointmentId",
		status: "documentReviewRequests.status",
	},
	fileObjects: {
		id: "fileObjects.id",
		sha256: "fileObjects.sha256",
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
	asc: (a: unknown) => ({ asc: a }),
	isNull: (column: unknown) => ({ isNull: column }),
	inArray: (column: unknown, values: unknown) => ({ inArray: [column, values] }),
}))

function mockSelectLimit(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
	return { from, where, limit }
}

function mockSelectOrdered(rows: unknown[]) {
	const orderBy = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ orderBy })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
	return { from, where, orderBy }
}

function mockSelectWhere(rows: unknown[]) {
	const where = jest.fn().mockResolvedValue(rows)
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
	return { from, where }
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
		// Drop queued once-values a failing case left behind.
		;(db.select as jest.Mock).mockReset()
		;(db.update as jest.Mock).mockReset()
		;(reviewRowRequiresCtcDecision as jest.Mock).mockResolvedValue(false)
	})

	describe("Certified True Copy (RON-125)", () => {
		it("parks a paid CTC in awaiting_enp_approval without starting the meeting", async () => {
			const locked = new Date("2030-03-15T14:00:00.000Z")
			jest.useFakeTimers()
			jest.setSystemTime(new Date("2030-03-15T13:55:00.000Z"))
			;(reviewRowRequiresCtcDecision as jest.Mock).mockResolvedValue(true)
			const bootstrap = jest.fn()

			mockSelectLimit([
				createReview({ notarizationType: "copy_certification", quoteScheduledAt: locked }),
			])
			mockSelectLimit([{ status: "confirmed", scheduledAt: locked, durationMinutes: 60 }])
			const appointmentUpdate = mockUpdateWhere()
			const reviewUpdate = mockUpdateWhere()

			await expect(
				tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated, {
					bootstrapQuicksignMeetings: bootstrap,
				})
			).resolves.toBe(true)

			// Inside the join window, but the ENP has not approved yet.
			expect(appointmentUpdate.set).toHaveBeenCalledWith(
				expect.objectContaining({ scheduledAt: locked, canStart: false })
			)
			expect(reviewUpdate.set).toHaveBeenCalledWith(
				expect.objectContaining({ status: "awaiting_enp_approval", quoteScheduledAt: locked })
			)
			expect(reviewUpdate.set).not.toHaveBeenCalledWith(
				expect.objectContaining({ status: "approved" })
			)
			expect(bootstrap).not.toHaveBeenCalled()
			expect(emitUpdated).toHaveBeenCalledWith("client-1", "enp-1", {
				reviewRequestId: "review-1",
				status: "awaiting_enp_approval",
				appointmentId: "apt-1",
			})
			jest.useRealTimers()
		})

		it("approves normally once the ENP has approved the CTC", async () => {
			;(reviewRowRequiresCtcDecision as jest.Mock).mockResolvedValue(true)
			mockSelectLimit([
				createReview({ notarizationType: "copy_certification", ctcDecision: "approved" }),
			])
			mockSelectLimit([{ status: "confirmed", scheduledAt: new Date(), durationMinutes: 60 }])
			mockUpdateWhere()
			const reviewUpdate = mockUpdateWhere()

			await expect(tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)).resolves.toBe(
				true
			)
			expect(reviewUpdate.set).toHaveBeenCalledWith(expect.objectContaining({ status: "approved" }))
		})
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

	it("keeps one meeting at the earliest signer time when signer schedules differ", async () => {
		const clientAt = "2030-09-10T08:00:00.000Z"
		const witnessAt = "2030-09-12T08:00:00.000Z"
		jest.useFakeTimers()
		jest.setSystemTime(new Date("2030-09-10T07:55:00.000Z"))
		const bootstrap = jest.fn().mockResolvedValue(undefined)

		mockSelectLimit([
			createReview({
				quoteScheduledAt: null,
				sessionSignerSlots: [
					{ role: "enp", scheduledAt: witnessAt },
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
				scheduledAt: new Date(clientAt),
				canStart: true,
			})
		)
		expect(bootstrap).toHaveBeenCalledWith({
			reviewId: "review-1",
			parentAppointmentId: "apt-1",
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
		mockSelectOrdered([])
		mockSelectOrdered([])
		mockUpdateWhere()

		await expect(tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)).resolves.toBe(
			true
		)
		expect(emitUpdated).toHaveBeenCalled()
	})

	it("locks the hybrid signing setup when the quote is paid", async () => {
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
		mockSelectOrdered([])
		mockSelectOrdered([])
		const reviewUpdate = mockUpdateWhere()

		await tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)

		expect(reviewUpdate.set).toHaveBeenCalledWith(
			expect.objectContaining({ status: "approved", hybridSetupLockedAt: expect.any(Date) })
		)
	})

	it("does not lock remote reviews", async () => {
		const scheduledAt = new Date("2030-03-15T14:00:00.000Z")
		mockSelectLimit([createReview({ quoteScheduledAt: scheduledAt })])
		mockSelectLimit([{ status: "confirmed", scheduledAt, durationMinutes: 60 }])
		mockUpdateWhere()
		const reviewUpdate = mockUpdateWhere()

		await tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)

		expect(reviewUpdate.set.mock.calls[0][0]).not.toHaveProperty("hybridSetupLockedAt")
	})

	it("re-seats the hybrid payment shell's documents from the review files", async () => {
		const at = "2030-03-15T14:00:00.000Z"
		const scheduledAt = new Date(at)
		const threeSeats = [
			{ role: "enp", scheduledAt: at },
			{ role: "principal", scheduledAt: at },
			{ role: "witness", scheduledAt: at },
		]
		mockSelectLimit([
			createReview({
				sessionMode: "hybrid",
				quoteScheduledAt: scheduledAt,
				sessionSignerSlots: threeSeats,
			}),
		])
		mockSelectLimit([{ status: "confirmed", scheduledAt, durationMinutes: 60 }])
		mockUpdateWhere()
		mockSelectOrdered([
			{
				fileObjectId: "review-a",
				displayName: "a.pdf",
				sessionSignerSlots: threeSeats,
				sessionSignerRoles: null,
				expectedSessionSignerCount: 3,
			},
			{
				fileObjectId: "review-b",
				displayName: "b.pdf",
				sessionSignerSlots: [{ role: "enp", scheduledAt: at }],
				sessionSignerRoles: ["enp"],
				expectedSessionSignerCount: 1,
			},
		])
		// Shell list is intentionally reversed vs review order — sha pairing must still seat correctly.
		mockSelectOrdered([
			{ fileObjectId: "doc-b", displayName: "b.pdf" },
			{ fileObjectId: "doc-a", displayName: "a.pdf" },
		])
		mockSelectWhere([
			{ id: "review-a", sha256: "sha-a" },
			{ id: "review-b", sha256: "sha-b" },
			{ id: "doc-a", sha256: "sha-a" },
			{ id: "doc-b", sha256: "sha-b" },
		])
		const docA = mockUpdateWhere()
		const docB = mockUpdateWhere()
		mockUpdateWhere()

		await tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)

		expect(docA.set).toHaveBeenCalledWith({
			sessionSignerSlots: threeSeats,
			sessionSignerRoles: ["enp", "principal", "witness"],
			expectedSessionSignerCount: 3,
		})
		expect(docA.where).toHaveBeenCalledWith({
			and: [
				{ eq: ["appointmentDocuments.appointmentId", "apt-1"] },
				{ eq: ["appointmentDocuments.fileObjectId", "doc-a"] },
			],
		})
		expect(docB.set).toHaveBeenCalledWith(
			expect.objectContaining({ sessionSignerRoles: ["enp"], expectedSessionSignerCount: 1 })
		)
		expect(docB.where).toHaveBeenCalledWith({
			and: [
				{ eq: ["appointmentDocuments.appointmentId", "apt-1"] },
				{ eq: ["appointmentDocuments.fileObjectId", "doc-b"] },
			],
		})
	})

	it("leaves shell documents alone when they cannot be paired with the review files", async () => {
		const at = "2030-03-15T14:00:00.000Z"
		const scheduledAt = new Date(at)
		mockSelectLimit([createReview({ sessionMode: "hybrid", quoteScheduledAt: scheduledAt })])
		mockSelectLimit([{ status: "confirmed", scheduledAt, durationMinutes: 60 }])
		mockUpdateWhere()
		mockSelectOrdered([
			{
				fileObjectId: "review-a",
				displayName: "a.pdf",
				sessionSignerSlots: [],
				sessionSignerRoles: null,
				expectedSessionSignerCount: 2,
			},
		])
		mockSelectOrdered([
			{ fileObjectId: "doc-a", displayName: "a.pdf" },
			{ fileObjectId: "doc-b", displayName: "b.pdf" },
		])
		const reviewUpdate = mockUpdateWhere()

		await tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)

		expect(db.update).toHaveBeenCalledTimes(2)
		expect(reviewUpdate.set).toHaveBeenCalledWith(expect.objectContaining({ status: "approved" }))
	})

	it("returns false when the appointment row is missing", async () => {
		mockSelectLimit([createReview()])
		mockSelectLimit([])

		await expect(tryFinalizeDocumentReviewAfterQuotePayment("apt-1", emitUpdated)).resolves.toBe(
			false
		)
	})
})
