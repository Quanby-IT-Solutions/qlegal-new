import {
	FEE_OTHER_REMARKS_REQUIRED_MESSAGE,
	FEE_REMARKS_REQUIRED_MESSAGE,
} from "@repo/contracts"
import {
	documentReviewOffers,
	documentReviewRequestFiles,
	documentReviewRequests,
} from "@repo/db/schema"

import { DocumentReviewRequestsService } from "./document-review-requests.service"

type Row = Record<string, unknown>

const state: {
	selectByTable: Map<unknown, Row[]>
	updates: Array<{ table: unknown; values: Row }>
	updateReturning: Map<unknown, Row[]>
} = {
	selectByTable: new Map(),
	updates: [],
	updateReturning: new Map(),
}

function chain(result: () => unknown, onFrom?: (table: unknown) => void) {
	const node: Record<string, unknown> = {}
	for (const key of ["where", "limit", "set", "returning", "orderBy", "innerJoin", "values"]) {
		node[key] = jest.fn(() => node)
	}
	node.from = jest.fn((table: unknown) => {
		onFrom?.(table)
		return node
	})
	node.then = (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
		Promise.resolve().then(result).then(resolve, reject)
	return node
}

// T-007 re-review: the offer path checks the offering ENP before the claim; these fixtures don't
// model certificates (covered in drr-offer-and-approved-reentry-freeze.spec.ts).
jest.mock("../auth-profile/lib/assert-notarization-not-frozen", () => ({
	...jest.requireActual("../auth-profile/lib/assert-notarization-not-frozen"),
	assertAppointmentNotarizationNotFrozen: jest.fn(async () => undefined),
}))
jest.mock("../appointments/lib/assert-enp-can-notarize", () => ({
	...jest.requireActual("../appointments/lib/assert-enp-can-notarize"),
	assertEnpCanNotarize: jest.fn(async () => undefined),
}))

jest.mock("@/config/env.config", () => {
	const exports = { __esModule: true, env: new Proxy({}, { get: () => undefined }) }
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => {
			let table: unknown
			return chain(
				() => state.selectByTable.get(table) ?? [],
				next => {
					table = next
				}
			)
		}),
		update: jest.fn((table: unknown) => {
			let values: Row = {}
			const node = chain(() => {
				state.updates.push({ table, values })
				return state.updateReturning.get(table) ?? []
			})
			node.set = jest.fn((next: Row) => {
				values = next
				return node
			})
			return node
		}),
		insert: jest.fn(() => chain(() => [])),
		delete: jest.fn(() => chain(() => [])),
	},
}))

const review = {
	id: "rev-1",
	status: "pending",
	enpUserId: "enp-1",
	clientUserId: "client-1",
	sessionMode: "remote",
	appointmentPurpose: "notarization",
	hybridSetupLockedAt: null,
	hybridParticipants: [],
	proposedSlots: [],
	quoteFeePhp: null,
	quoteDurationMinutes: null,
	workspaceSubOrgId: null,
	clientRecordingRequested: false,
	uploadLimitMb: null,
	signerAdmissionMode: null,
	notarizationType: "acknowledgment",
}

function makeService() {
	const tokens = {
		assertSufficientSessionQredits: jest.fn(async () => undefined),
		resolveEnpWalletWorkspaceForActor: jest.fn(async () => null),
	}
	const googleCalendar = { assertSlotsAvailable: jest.fn(async () => undefined) }
	const service = new DocumentReviewRequestsService(
		{} as never,
		{ emitToUser: jest.fn() } as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		tokens as never,
		googleCalendar as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never
	)
	const internals = service as unknown as Record<string, jest.Mock>
	const loadOrderedReviewFiles = jest.fn(async () => [{ fileObjectId: "file-a" }])
	internals.assertEnpCanRespondToReview = jest.fn(async () => review)
	internals.loadOrderedReviewFiles = loadOrderedReviewFiles
	internals.notifySecretaryUsersForEnp = jest.fn()
	return { service, internals, loadOrderedReviewFiles }
}

const slots = [
	{ role: "enp" as const, scheduledAt: "2026-12-01T02:00:00.000Z" },
	{ role: "principal" as const, scheduledAt: "2026-12-01T02:00:00.000Z" },
]

function line(fileObjectId: string, feePhp: number, feeRemarks?: string) {
	return {
		fileObjectId,
		notarizationType: "oath_affirmation" as const,
		feePhp,
		...(feeRemarks !== undefined ? { feeRemarks } : {}),
		edstCount: 0,
		documentType: "Affidavit",
		documentTypeConfirmed: true,
		signingStatusConfirmed: true,
		signingMode: "live" as const,
		sessionSignerSlots: slots,
	}
}

function send(
	lineItems: Array<{ fileObjectId: string; feePhp: number; feeRemarks?: string }>,
	files = lineItems.map(item => ({ fileObjectId: item.fileObjectId }))
) {
	state.selectByTable.set(documentReviewRequests, [review])
	const made = makeService()
	made.loadOrderedReviewFiles.mockResolvedValue(files)
	return made.service.sendQuote(
		{ userId: "enp-1" } as never,
		{
			id: "rev-1",
			clientTimeDecision: "no_client_time",
			quoteProposedSlots: [],
			paymentChannel: "cash",
			lineItems: lineItems.map(item => line(item.fileObjectId, item.feePhp, item.feeRemarks)),
		} as never
	)
}

function fileUpdates() {
	return state.updates.filter(update => update.table === documentReviewRequestFiles)
}

beforeEach(() => {
	state.selectByTable = new Map()
	state.updates = []
	state.updateReturning = new Map()
})

describe("sendQuote fee remarks", () => {
	it("requires remarks on a ₱0 line and does not write the quote", async () => {
		await expect(send([{ fileObjectId: "file-a", feePhp: 0 }])).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: FEE_REMARKS_REQUIRED_MESSAGE,
		})
		expect(fileUpdates()).toHaveLength(0)
	})

	it("saves a trimmed remark on a ₱0 line", async () => {
		await expect(
			send([{ fileObjectId: "file-a", feePhp: 0, feeRemarks: "  Pro bono or legal aid  " }])
		).rejects.toThrow("Quote update failed")

		expect(fileUpdates()).toEqual([
			expect.objectContaining({
				values: expect.objectContaining({
					feePhp: 0,
					feeRemarks: "Pro bono or legal aid",
				}),
			}),
		])
	})

	it("requires a rate or reason on a charged line and remarks when Other is selected", async () => {
		await expect(send([{ fileObjectId: "file-a", feePhp: 100 }])).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: FEE_REMARKS_REQUIRED_MESSAGE,
		})
		expect(fileUpdates()).toHaveLength(0)

		await expect(
			send([{ fileObjectId: "file-a", feePhp: 250, feeRemarks: "Other" }])
		).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: FEE_OTHER_REMARKS_REQUIRED_MESSAGE,
		})
		expect(fileUpdates()).toHaveLength(0)

		await expect(
			send([{ fileObjectId: "file-a", feePhp: 250, feeRemarks: "Standard Rate" }])
		).rejects.toThrow("Quote update failed")
		expect(fileUpdates()).toEqual([
			expect.objectContaining({
				values: expect.objectContaining({
					feePhp: 250,
					feeRemarks: "Standard Rate",
				}),
			}),
		])
	})

	it("stores a trimmed charged remark alongside a ₱0 remark", async () => {
		await expect(
			send([
				{ fileObjectId: "file-a", feePhp: 100, feeRemarks: "  Collected at the office  " },
				{ fileObjectId: "file-b", feePhp: 0, feeRemarks: "Professional or family courtesy" },
			])
		).rejects.toThrow("Quote update failed")

		expect(fileUpdates().map(update => update.values)).toEqual([
			expect.objectContaining({ feePhp: 100, feeRemarks: "Collected at the office" }),
			expect.objectContaining({ feePhp: 0, feeRemarks: "Professional or family courtesy" }),
		])
	})

	it("forwards a marketplace offer payload into sendQuote, including a charged remark", async () => {
		const { service, internals } = makeService()
		internals.buildEnpSessionContext = jest.fn(async () => ({ userId: "enp-1" }))
		internals.sendQuote = jest.fn(async () => ({ id: "rev-1" }))
		internals.shapeMany = jest.fn(async (rows: unknown[]) => rows)
		const chargedRemark = "Collected at the office"
		state.selectByTable.set(documentReviewOffers, [
			{
				id: "offer-1",
				enpUserId: "enp-1",
				status: "active",
				payloadJson: {
					lineItems: [{ fileObjectId: "file-a", feePhp: 100, feeRemarks: chargedRemark }],
				},
			},
		])
		state.selectByTable.set(documentReviewRequests, [
			{ id: "rev-1", status: "open", enpUserId: null },
		])
		state.updateReturning.set(documentReviewRequests, [{ id: "rev-1", status: "pending" }])

		await (
			service as unknown as {
				applyMarketplaceOfferForAccept: (
					ctx: unknown,
					row: unknown,
					offerId: string
				) => Promise<unknown>
			}
		).applyMarketplaceOfferForAccept(
			{ userId: "client-1" },
			{ id: "rev-1", status: "open", enpUserId: null, clientUserId: "client-1" },
			"offer-1"
		)

		expect(internals.sendQuote).toHaveBeenCalledWith(
			{ userId: "enp-1" },
			expect.objectContaining({
				id: "rev-1",
				lineItems: [expect.objectContaining({ feePhp: 100, feeRemarks: chargedRemark })],
			})
		)
		expect(fileUpdates()).toHaveLength(0)
	})
})
