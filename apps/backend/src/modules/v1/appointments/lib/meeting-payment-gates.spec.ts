import { ORPCError } from "@orpc/server"

import { db } from "@/common/database/database.client"

import { assertMeetingNotarizedPdfViewAllowed } from "./meeting-payment-gates"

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
	},
	clientWalletLedger: {
		appointmentId: "appointmentId",
		amountPhp: "amountPhp",
		entryType: "entryType",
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

	it("blocks non-cash viewers when fees exist and payment has not succeeded", async () => {
		mockSelectResolved([{ feePhp: 100 }])
		mockNoTimeExtension()
		mockSelectLimit([], { withOrderBy: true })
		mockSelectResolved([]) // no wallet quote_apply

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
				bookingPaymentMethod: "online",
			})
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "Complete session fee payment before viewing or downloading notarized documents",
		})
	})

	it("allows non-ENP when wallet credit fully covers fees without a card intent", async () => {
		mockSelectResolved([{ feePhp: 100 }])
		mockNoTimeExtension()
		mockSelectLimit([], { withOrderBy: true })
		mockSelectResolved([{ amountPhp: 100, entryType: "quote_apply" }])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
				bookingPaymentMethod: "online",
			})
		).resolves.toBeUndefined()
	})

	it("blocks when wallet credit only partially covers fees", async () => {
		mockSelectResolved([{ feePhp: 100 }])
		mockNoTimeExtension()
		mockSelectLimit([], { withOrderBy: true })
		mockSelectResolved([{ amountPhp: 40, entryType: "quote_apply" }])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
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
		mockSelectResolved([])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
		).rejects.toBeInstanceOf(ORPCError)
	})
})
