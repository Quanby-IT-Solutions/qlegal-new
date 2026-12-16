import { DocumentReviewRequestsService } from "./document-review-requests.service"

const state: { rows: Array<Record<string, unknown>> } = { rows: [] }

jest.mock("@/config/env.config", () => {
	const exports = { __esModule: true, env: new Proxy({}, { get: () => undefined }) }
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("../appointments/lib/consultation-slot-holds", () => ({
	assertNotarizationSlotsOpen: jest.fn(async () => undefined),
}))

jest.mock("../registry/lib/reserve-enb-on-quote-paid", () => ({
	AWAITING_NOTARIZATION_REASON: "awaiting",
	tryReserveEnbEntriesForPaidQuote: jest.fn(async () => undefined),
}))

jest.mock("../quicksign/lib/prune-orphan-appointment-document-links", () => ({
	pruneOrphanAppointmentDocumentLinks: jest.fn(async () => undefined),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => {
			const node: Record<string, unknown> = {}
			node.from = jest.fn(() => node)
			node.where = jest.fn(async () => state.rows)
			return node
		}),
	},
}))

function service(holds: Record<string, "settle" | "pause" | null>) {
	const quoteExpiryHold = jest.fn(async (appointmentId: string) => holds[appointmentId] ?? null)
	const releaseUploadToOpenPool = jest.fn(async () => ({}))
	const instance = Object.create(DocumentReviewRequestsService.prototype) as {
		log: { error: jest.Mock }
		quoteExternalPayment: { quoteExpiryHold: jest.Mock }
		releaseUploadToOpenPool: jest.Mock
		expireQuotedRequests(): Promise<number>
	}
	instance.log = { error: jest.fn() }
	instance.quoteExternalPayment = { quoteExpiryHold }
	instance.releaseUploadToOpenPool = releaseUploadToOpenPool
	return { instance, quoteExpiryHold, releaseUploadToOpenPool }
}

const past = new Date(Date.now() - 60_000)
const quoted = (id: string, quoteAppointmentId: string | null) => ({
	id,
	status: "quote_sent",
	enpUserId: "enp-1",
	quoteAppointmentId,
	quoteExpiresAt: past,
})

describe("expireQuotedRequests", () => {
	beforeEach(() => {
		state.rows = []
	})

	it("does not expire a quote whose client submitted proof of payment", async () => {
		state.rows = [quoted("review-paused", "apt-paused")]
		const { instance, releaseUploadToOpenPool } = service({ "apt-paused": "pause" })

		await expect(instance.expireQuotedRequests()).resolves.toBe(0)
		expect(releaseUploadToOpenPool).not.toHaveBeenCalled()
	})

	it("does not expire a quote that is already paid", async () => {
		state.rows = [quoted("review-paid", "apt-paid")]
		const { instance, releaseUploadToOpenPool } = service({ "apt-paid": "settle" })

		await expect(instance.expireQuotedRequests()).resolves.toBe(0)
		expect(releaseUploadToOpenPool).not.toHaveBeenCalled()
	})

	it("still expires unpaid quotes, including ones without a payment shell", async () => {
		state.rows = [
			quoted("review-paused", "apt-paused"),
			quoted("review-unpaid", "apt-unpaid"),
			quoted("review-no-shell", null),
		]
		const { instance, quoteExpiryHold, releaseUploadToOpenPool } = service({
			"apt-paused": "pause",
		})

		await expect(instance.expireQuotedRequests()).resolves.toBe(2)
		expect(quoteExpiryHold).toHaveBeenCalledTimes(2)
		expect(releaseUploadToOpenPool.mock.calls.map(call => call[0].id)).toEqual([
			"review-unpaid",
			"review-no-shell",
		])
	})
})
