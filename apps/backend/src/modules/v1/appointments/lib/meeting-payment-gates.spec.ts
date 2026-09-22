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
	clientWalletLedger: {
		appointmentId: "appointmentId",
		amountPhp: "amountPhp",
		entryType: "entryType",
	},
	enbAccessRequests: {
		id: "id",
		requesterUserId: "requesterUserId",
		appointmentId: "appointmentId",
		documentFileObjectId: "documentFileObjectId",
		certifiedTrueCopy: "certifiedTrueCopy",
		outcome: "outcome",
		requesterPaymentMethod: "requesterPaymentMethod",
	},
	fileObjects: { id: "id", purpose: "purpose", deletedAt: "deletedAt" },
	paymentIntents: {
		id: "id",
		appointmentId: "appointmentId",
		enbAccessRequestId: "enbAccessRequestId",
		purpose: "purpose",
		status: "status",
		paidAt: "paidAt",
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
		mockSelectLimit([{ id: "pi-1" }], { withOrderBy: true })

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
		).resolves.toBeUndefined()
	})

	// The certified-true-copy gate that used to live here is gone. It applied to the booking
	// client and to nobody else, so the one person who commissioned the act was the one
	// person who could not read it, while a witness on the same document could. FR-DEL-01..05
	// and NFR-OFF-04 say the client views, downloads, shares and keeps it offline.
	it("allows the client to view their own document after the session ends", async () => {
		mockSelectResolved([])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
		).resolves.toBeUndefined()
	})

	it("allows a witness to view after the session ends, as it always did", async () => {
		mockSelectResolved([])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "witness-1", "enp-1")
		).resolves.toBeUndefined()
	})

	// Reading your own document is free; the notarial session fee is a separate debt and is
	// still collected. Removing the copy gate must not have removed this one.
	it("still blocks the client when the session fee is unpaid", async () => {
		mockSelectResolved([{ feePhp: 500 }])
		mockSelectLimit([], { withOrderBy: true })
		mockSelectResolved([])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "Complete session fee payment before viewing or downloading notarized documents",
		})
	})

	it("throws ORPCError instances for payment blocks", async () => {
		mockSelectResolved([{ feePhp: 10 }])
		mockSelectLimit([], { withOrderBy: true })
		mockSelectResolved([])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1")
		).rejects.toBeInstanceOf(ORPCError)
	})
})
