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

	it("blocks ended-session client without a granted CTC request", async () => {
		mockSelectResolved([])
		mockSelectLimit([])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
				appointmentStatus: "ended",
				clientUserId: "client-1",
				documentFileObjectId: "doc-1",
			})
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message:
				"View and download are available after your notary approves your certified true copy request",
		})
	})

	it("allows ended-session client with granted cash CTC", async () => {
		mockSelectResolved([])
		mockSelectLimit([
			{
				id: "req-1",
				requesterPaymentMethod: "cash",
			},
		])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
				appointmentStatus: "ended",
				clientUserId: "client-1",
				documentFileObjectId: "doc-1",
			})
		).resolves.toBeUndefined()
	})

	it("blocks ended-session client with online CTC until CTC payment succeeds", async () => {
		mockSelectResolved([])
		mockSelectLimit([
			{
				id: "req-1",
				requesterPaymentMethod: "online",
			},
		])
		mockSelectLimit([], { withOrderBy: true })

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
				appointmentStatus: "ended",
				clientUserId: "client-1",
				documentFileObjectId: "doc-1",
			})
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message:
				"Complete your certified true copy fee payment before viewing or downloading this document",
		})
	})

	it("allows ended-session client after online CTC payment succeeds", async () => {
		mockSelectResolved([])
		mockSelectLimit([
			{
				id: "req-1",
				requesterPaymentMethod: "online",
			},
		])
		mockSelectLimit([{ id: "pi-ctc" }], { withOrderBy: true })

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
				appointmentStatus: "ended",
				clientUserId: "client-1",
				documentFileObjectId: "doc-1",
			})
		).resolves.toBeUndefined()
	})

	it("skips CTC gate for non-client viewers after session ends", async () => {
		mockSelectResolved([])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "witness-1", "enp-1", {
				appointmentStatus: "ended",
				clientUserId: "client-1",
				documentFileObjectId: "doc-1",
			})
		).resolves.toBeUndefined()
	})

	it("skips CTC gate when documentFileObjectId is blank", async () => {
		mockSelectResolved([])

		await expect(
			assertMeetingNotarizedPdfViewAllowed("apt-1", "client-1", "enp-1", {
				appointmentStatus: "ended",
				clientUserId: "client-1",
				documentFileObjectId: "   ",
			})
		).resolves.toBeUndefined()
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
