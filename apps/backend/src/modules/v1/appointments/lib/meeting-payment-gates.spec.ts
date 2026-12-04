import { ORPCError } from "@orpc/server"

import { db } from "@/common/database/database.client"
import {
	isCtcAppointmentLockedForViewer,
	isNotarizedRecordLockedByOpenCtc,
} from "@/modules/v1/document-review-requests/lib/ctc-download-gate"

import {
	assertMeetingNotarizedPdfViewAllowed,
	isMeetingNotarizedPdfUnlockedForClients,
} from "./meeting-payment-gates"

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
	appointmentDocuments: {
		appointmentId: "appointmentId",
		feePhp: "feePhp",
		fileObjectId: "fileObjectId",
	},
	sessionRooms: {
		appointmentId: "appointmentId",
		extensionRequestedAt: "extensionRequestedAt",
	},
	clientTokenLedger: {
		appointmentId: "appointmentId",
		entryType: "entryType",
		createdAt: "createdAt",
		metadata: "metadata",
	},
	fileObjects: { id: "id", purpose: "purpose", deletedAt: "deletedAt" },
	paymentIntents: {
		id: "id",
		appointmentId: "appointmentId",
		purpose: "purpose",
		status: "status",
		amount: "amount",
		paidAt: "paidAt",
		updatedAt: "updatedAt",
	},
}))

jest.mock("@/modules/v1/document-review-requests/lib/ctc-download-gate", () => ({
	CTC_DOWNLOAD_LOCKED_MESSAGE: "locked until released",
	isCtcAppointmentLockedForViewer: jest.fn().mockResolvedValue(false),
	isNotarizedRecordLockedByOpenCtc: jest.fn().mockResolvedValue(false),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

function mockSelectResolved(rows: unknown[]) {
	const where = jest.fn().mockResolvedValue(rows)
	const from = jest.fn().mockReturnValue({
		innerJoin: jest.fn().mockReturnValue({ where }),
		where,
	})
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
}

/** No extra 30-minute blocks: ledger empty, payments empty, no pending request. */
function mockNoTimeExtension() {
	mockSelectResolved([])
	mockSelectResolved([])
	mockSelectResolved([{ extensionRequestedAt: null }])
}

function mockSelectLimit(rows: unknown[], options?: { withOrderBy?: boolean }) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockReturnValue({ limit })
	const where = jest.fn().mockReturnValue(options?.withOrderBy ? { orderBy, limit } : { limit })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
}

describe("assertMeetingNotarizedPdfViewAllowed", () => {
	beforeEach(() => {
		;(db.select as jest.Mock).mockReset()
	})

	it("allows the ENP without checking fees", async () => {
		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "enp-1", "enp-1")
		).resolves.toBeUndefined()
		expect(db.select).not.toHaveBeenCalled()
	})

	describe("RON-201: Certified True Copy lock", () => {
		const recordLock = isNotarizedRecordLockedByOpenCtc as jest.Mock
		const appointmentLock = isCtcAppointmentLockedForViewer as jest.Mock

		afterEach(() => {
			recordLock.mockResolvedValue(false)
			appointmentLock.mockResolvedValue(false)
		})

		it("refuses the principal (403) while their CTC on the record is open", async () => {
			recordLock.mockResolvedValue(true)

			await expect(
				assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
					documentFileObjectId: "doc-1",
				})
			).rejects.toMatchObject({ code: "FORBIDDEN", message: "locked until released" })
			expect(recordLock).toHaveBeenCalledWith({
				viewerUserId: "client-1",
				appointmentId: "apt-1",
				documentFileId: "doc-1",
			})
			expect(db.select).not.toHaveBeenCalled()
		})

		it("refuses the principal (403) on the CTC's own quote appointment before release", async () => {
			appointmentLock.mockResolvedValue(true)

			await expect(
				assertMeetingNotarizedPdfViewAllowed("apt-ctc", "client-1", "enp-1", {
					documentFileObjectId: "doc-1",
				})
			).rejects.toMatchObject({ code: "FORBIDDEN" })
		})

		it("never gates the originating ENP", async () => {
			recordLock.mockResolvedValue(true)
			appointmentLock.mockResolvedValue(true)

			await expect(
				assertMeetingNotarizedPdfViewAllowed("apt-1", "enp-1", "enp-1", {
					documentFileObjectId: "doc-1",
				})
			).resolves.toBeUndefined()
		})

		it("lets the principal through once no CTC holds the record (released or none)", async () => {
			mockSelectResolved([{ feePhp: 0 }])

			await expect(
				assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
					documentFileObjectId: "doc-1",
				})
			).resolves.toBeUndefined()
		})
	})

	it("allows non-ENP when there are no session fees", async () => {
		mockSelectResolved([{ feePhp: 0 }, { feePhp: null }])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
		).resolves.toBeUndefined()
	})

	it("allows billing-arrangement bookings without a succeeded online intent", async () => {
		mockSelectResolved([{ feePhp: 100 }])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
				bookingPaymentMethod: "billed",
			})
		).resolves.toBeUndefined()
	})

	it("allows cash bookings with fees without a succeeded online intent", async () => {
		mockSelectResolved([{ feePhp: 100 }])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
				bookingPaymentMethod: "cash",
			})
		).resolves.toBeUndefined()
	})

	it("allows waived / pro bono bookings without a succeeded online intent", async () => {
		mockSelectResolved([{ feePhp: 100 }])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
				bookingPaymentMethod: "waived",
			})
		).resolves.toBeUndefined()
	})

	it("blocks non-cash viewers when fees exist and payment has not succeeded", async () => {
		mockSelectResolved([{ feePhp: 100 }])
		mockNoTimeExtension()
		mockSelectLimit([], { withOrderBy: true })

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
				bookingPaymentMethod: "online",
			})
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "Complete session fee payment before viewing or downloading notarized documents",
		})
	})

	it("blocks when there is no succeeded payment even if wallet credit would cover fees", async () => {
		mockSelectResolved([{ feePhp: 100 }])
		mockNoTimeExtension()
		mockSelectLimit([], { withOrderBy: true })

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
				bookingPaymentMethod: "online",
			})
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "Complete session fee payment before viewing or downloading notarized documents",
		})
	})

	it("allows non-ENP when fees are paid online", async () => {
		mockSelectResolved([{ feePhp: 50 }, { feePhp: 25.9 }])
		mockNoTimeExtension()
		mockSelectLimit([{ id: "pi-1" }], { withOrderBy: true })

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
		).resolves.toBeUndefined()
	})

	it("allows ended-session client without a certified true copy request", async () => {
		mockSelectResolved([])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
				appointmentStatus: "ended",
				clientUserId: "client-1",
				documentFileObjectId: "doc-1",
			})
		).resolves.toBeUndefined()
	})

	it("blocks notarized documents while the extra ₱50 is still unpaid", async () => {
		mockSelectResolved([{ feePhp: 100 }])
		mockSelectResolved([])
		mockSelectResolved([])
		mockSelectResolved([{ extensionRequestedAt: new Date("2026-10-21T00:00:00.000Z") }])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message:
				"Pay the extra meeting time on your session fee before viewing or downloading notarized documents",
		})
	})

	it("blocks notarized documents until the extra meeting time is paid", async () => {
		mockSelectResolved([{ feePhp: 100 }])
		mockSelectResolved([{ createdAt: new Date("2026-10-21T00:00:00.000Z") }])
		mockSelectResolved([])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message:
				"Pay the extra meeting time on your session fee before viewing or downloading notarized documents",
		})
	})

	it("still blocks when the paid checkout was opened before the extra time", async () => {
		mockSelectResolved([{ feePhp: 100 }])
		mockSelectResolved([{ createdAt: new Date("2026-10-21T00:10:00.000Z") }])
		mockSelectResolved([
			{
				amount: "700",
				createdAt: new Date("2026-10-21T00:00:00.000Z"),
			},
		])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message:
				"Pay the extra meeting time on your session fee before viewing or downloading notarized documents",
		})
	})

	it("allows notarized documents after a payment that covers the extra meeting time", async () => {
		mockSelectResolved([{ feePhp: 100 }])
		mockSelectResolved([{ createdAt: new Date("2026-10-21T00:00:00.000Z") }])
		mockSelectResolved([
			{
				amount: "50",
				createdAt: new Date("2026-10-21T00:05:00.000Z"),
			},
		])
		mockSelectLimit([{ id: "pi-1" }], { withOrderBy: true })

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
		).resolves.toBeUndefined()
	})

	it("does not block a ₱0 quote while an extension request is pending", async () => {
		mockSelectResolved([{ feePhp: 0 }])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
		).resolves.toBeUndefined()
		expect(db.select).toHaveBeenCalledTimes(1)
	})

	it("does not block a ₱0 quote after an extension Qredit was charged", async () => {
		mockSelectResolved([{ feePhp: null }])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
		).resolves.toBeUndefined()
		expect(db.select).toHaveBeenCalledTimes(1)
	})

	it("throws ORPCError instances for payment blocks", async () => {
		mockSelectResolved([{ feePhp: 10 }])
		mockNoTimeExtension()
		mockSelectLimit([], { withOrderBy: true })

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
		).rejects.toBeInstanceOf(ORPCError)
	})
})

describe("isMeetingNotarizedPdfUnlockedForClients", () => {
	beforeEach(() => {
		;(db.select as jest.Mock).mockReset()
	})

	it("is false while online session fees are unpaid", async () => {
		mockSelectResolved([{ feePhp: 100 }])
		mockNoTimeExtension()
		mockSelectLimit([], { withOrderBy: true })

		await expect(isMeetingNotarizedPdfUnlockedForClients("apt-1")).resolves.toBe(false)
	})

	it("is true for cash bookings even when fees exist", async () => {
		mockSelectResolved([{ feePhp: 100 }])

		await expect(
			isMeetingNotarizedPdfUnlockedForClients("apt-1", { bookingPaymentMethod: "cash" })
		).resolves.toBe(true)
	})

	it("is true for waived / pro bono bookings even when fees exist", async () => {
		mockSelectResolved([{ feePhp: 100 }])

		await expect(
			isMeetingNotarizedPdfUnlockedForClients("apt-1", { bookingPaymentMethod: "waived" })
		).resolves.toBe(true)
	})
})
