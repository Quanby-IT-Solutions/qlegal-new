/**
 * RON-156: service-level permission and transition tests for the Certified True Copy flow.
 * Each refusal is checked before any write, so a wrong viewer never changes a request.
 */
import { DocumentReviewRequestsService } from "./document-review-requests.service"

type Row = Record<string, unknown>

const state: {
	selects: Row[][]
	updates: Array<Record<string, unknown>>
	updateResult: Row[] | null
} = { selects: [], updates: [], updateResult: null }

function chain(result: () => unknown) {
	const node: Record<string, unknown> = {}
	for (const key of [
		"from",
		"where",
		"limit",
		"set",
		"returning",
		"orderBy",
		"innerJoin",
		"leftJoin",
	]) {
		node[key] = jest.fn(() => node)
	}
	node.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
		Promise.resolve(result()).then(resolve, reject)
	return node
}

jest.mock("@/config/env.config", () => {
	const exports = { __esModule: true, env: new Proxy({}, { get: () => undefined }) }
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => chain(() => state.selects.shift() ?? [])),
		update: jest.fn(() => {
			const node = chain(() => state.updateResult ?? [])
			node.set = jest.fn((v: Record<string, unknown>) => {
				state.updates.push(v)
				return node
			})
			return node
		}),
	},
}))

const secretaryCanViewForEnp = jest.fn(async () => false)
jest.mock("../secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn(async () => false),
	secretaryCanViewForEnp: (...args: unknown[]) => secretaryCanViewForEnp(...(args as [])),
}))

jest.mock("../appointments/lib/enp-quote-vat", () => ({
	resolveEnpQuoteVatApplied: jest.fn(async () => false),
}))

jest.mock("../auth-profile/lib/assert-profile-kyc-verified", () => ({
	assertProfileKycVerified: jest.fn(async () => ({ ok: true })),
}))

function makeService() {
	const events = { emitToUser: jest.fn() }
	const service = new DocumentReviewRequestsService(
		{ sendTransactional: jest.fn(async () => undefined) } as never,
		events as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never
	)
	const internals = service as unknown as {
		notifySecretaryUsersForEnp: jest.Mock
		sendCtcStepEmails: jest.Mock
	}
	internals.notifySecretaryUsersForEnp = jest.fn()
	internals.sendCtcStepEmails = jest.fn(async () => undefined)
	return { service, events, internals }
}

const ctx = (userId: string) => ({ userId }) as never

const ctcRow = (overrides: Row = {}): Row => ({
	id: "rev-1",
	clientUserId: "principal-1",
	enpUserId: "enp-1",
	status: "pending",
	ctcStage: "under_review",
	ctcDecision: null,
	quoteAppointmentId: null,
	...overrides,
})

const denyInput = {
	id: "rev-1",
	reasons: ["no_matching_records" as const],
	explanation: "Not found.",
	additionalRequirements: [],
}

beforeEach(() => {
	state.selects = []
	state.updates = []
	state.updateResult = null
	secretaryCanViewForEnp.mockReset().mockResolvedValue(false)
})

describe("CTC decision permissions (approveCtc / denyCtc)", () => {
	it("requires a signed-in viewer", async () => {
		const { service } = makeService()
		await expect(service.denyCtc(null, denyInput)).rejects.toMatchObject({ code: "UNAUTHORIZED" })
	})

	it("refuses an unknown request and a request that is not a CTC", async () => {
		const { service } = makeService()
		state.selects = [[]]
		await expect(service.denyCtc(ctx("enp-1"), denyInput)).rejects.toMatchObject({
			code: "NOT_FOUND",
		})
		state.selects = [[ctcRow({ ctcStage: null })]]
		await expect(service.denyCtc(ctx("enp-1"), denyInput)).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
	})

	it.each([
		["another ENP", "enp-2"],
		["a secretary", "secretary-1"],
		["the principal", "principal-1"],
		["an unrelated user", "stranger-1"],
	])("refuses %s, with no write", async (_label, userId) => {
		const { service } = makeService()
		state.selects = [[ctcRow()]]
		await expect(service.denyCtc(ctx(userId), denyInput)).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
		state.selects = [[ctcRow()]]
		await expect(service.approveCtc(ctx(userId), { id: "rev-1" } as never)).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
		expect(state.updates).toHaveLength(0)
	})

	it.each(["approved_awaiting_payment", "denied", "paid_ready", "certified_released", "cancelled"])(
		"refuses the originating ENP once the request is %s",
		async stage => {
			const { service } = makeService()
			state.selects = [
				[ctcRow({ ctcStage: stage, ctcDecision: stage === "denied" ? "denied" : null })],
			]
			await expect(service.denyCtc(ctx("enp-1"), denyInput)).rejects.toMatchObject({
				code: "CONFLICT",
			})
			expect(state.updates).toHaveLength(0)
		}
	)
})

describe("sendCtcQuote permissions", () => {
	it("refuses anyone but the originating ENP", async () => {
		const { service } = makeService()
		for (const userId of ["enp-2", "secretary-1", "principal-1"]) {
			state.selects = [[ctcRow({ ctcStage: "approved_awaiting_payment", ctcDecision: "approved" })]]
			await expect(
				service.sendCtcQuote(ctx(userId), { id: "rev-1", feePhp: 500 } as never)
			).rejects.toMatchObject({ code: "FORBIDDEN" })
		}
		expect(state.updates).toHaveLength(0)
	})

	it("refuses a quote before the request is approved", async () => {
		const { service } = makeService()
		state.selects = [[ctcRow({ ctcStage: "under_review" })]]
		await expect(
			service.sendCtcQuote(ctx("enp-1"), { id: "rev-1", feePhp: 500 } as never)
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		expect(state.updates).toHaveLength(0)
	})
})

describe("sendCtcQuote fee only (RON-234)", () => {
	it("stores only the notarial fee on the CTC file and clears any eDST (eDST exempt)", async () => {
		const { service } = makeService()
		const internals = service as unknown as Record<string, unknown>
		internals.loadOrderedReviewFiles = jest.fn(async () => [{ fileObjectId: "copy-1" }])
		internals.assertCtcQuoteHasPayableChannel = jest.fn(async () => undefined)
		internals.prepareQuotePaymentAfterSend = jest.fn(async () => undefined)
		internals.emitCtcStatus = jest.fn()
		internals.shapeMany = jest.fn(async (rows: Row[]) => rows)
		internals.sendCtcStepEmails = jest.fn(async () => undefined)
		internals.tokens = {
			assertSufficientSessionQredits: jest.fn(async () => undefined),
			resolveEnpWalletWorkspaceForActor: jest.fn(async () => null),
		}
		const row = ctcRow({ ctcStage: "approved_awaiting_payment", ctcDecision: "approved" })
		state.selects = [[row], [{ ...row, status: "quote_sent" }]]
		state.updateResult = [{ ...row, status: "quote_sent" }]

		await service.sendCtcQuote(ctx("enp-1"), { id: "rev-1", feePhp: 300 })

		const fileUpdate = state.updates[0]!
		expect(fileUpdate).toMatchObject({
			feePhp: 300,
			notarizationType: "copy_certification",
			edstCount: 0,
			edstAmountCentavos: null,
			edstAtcCode: null,
			edstStamps: [],
		})
		// No Qredit / session surcharge is quoted on the request row (RON-190).
		expect(state.updates[1]).toMatchObject({ status: "quote_sent", quoteFeePhp: null })
		// RON-238: the ENP needs exactly 1 Qredit for a CTC request.
		const tokens = internals.tokens as { assertSufficientSessionQredits: jest.Mock }
		expect(tokens.assertSufficientSessionQredits).toHaveBeenCalledWith(
			expect.objectContaining({ enpUserId: "enp-1", certifiedTrueCopy: true })
		)
	})
})

describe("prepareQuicksignSigning eDST gate (RON-234)", () => {
	function prepare(row: Row) {
		const { service } = makeService()
		const internals = service as unknown as Record<string, unknown>
		internals.tryInitiateQuicksignProjectForPlotting = jest.fn(async () => true)
		internals.loadOrderedReviewFiles = jest.fn(async () => [{ quicksignProjectId: null }])
		// Review row, then the stamped (eDST-carrying) files the gate would read.
		state.selects = [[row], [{ edstTransactionNo: null, edstPaidAt: null, edstAtcCode: null }]]
		return service.prepareQuicksignSigning(ctx("enp-1"), "rev-1", {
			scope: "current",
			projectId: "qs-1",
		})
	}
	const approved = { status: "approved", approvedPath: "quicksign", detailsReviewedAt: null }

	it("never gates a CTC on eDST details, even one quoted with eDST under RON-223", async () => {
		await expect(prepare(ctcRow({ ...approved, ctcStage: "paid_ready" }))).resolves.toMatchObject({
			initiatedCount: 1,
		})
	})

	it("still gates a regular IEN upload with unsaved eDST details", async () => {
		await expect(prepare(ctcRow({ ...approved, ctcStage: null }))).rejects.toMatchObject({
			code: "UNPROCESSABLE_CONTENT",
		})
	})
})

describe("CTC letters (IDOR)", () => {
	const letterRow = { clientUserId: "principal-1", enpUserId: "enp-1", ctcLetter: null }

	it("getCtcLetterPdf refuses an unrelated user", async () => {
		const { service } = makeService()
		state.selects = [[letterRow]]
		await expect(service.getCtcLetterPdf(ctx("stranger-1"), { id: "rev-1" })).rejects.toMatchObject(
			{ code: "FORBIDDEN" }
		)
		expect(secretaryCanViewForEnp).toHaveBeenCalledWith("stranger-1", "enp-1")
	})

	it("getCtcLetterPdf lets the principal, the ENP and the ENP's secretary through", async () => {
		const { service } = makeService()
		for (const userId of ["principal-1", "enp-1"]) {
			state.selects = [[letterRow]]
			// Past the access check, a request with no letter yet is NOT_FOUND.
			await expect(service.getCtcLetterPdf(ctx(userId), { id: "rev-1" })).rejects.toMatchObject({
				code: "NOT_FOUND",
			})
		}
		secretaryCanViewForEnp.mockResolvedValue(true)
		state.selects = [[letterRow]]
		await expect(
			service.getCtcLetterPdf(ctx("secretary-1"), { id: "rev-1" })
		).rejects.toMatchObject({ code: "NOT_FOUND" })
	})

	it("getCtcRequestLetterPdf refuses an unrelated user before reading the file", async () => {
		const { service } = makeService()
		state.selects = [
			[{ clientUserId: "principal-1", enpUserId: "enp-1" }],
			[{ ctcRequestLetter: {} }],
		]
		await expect(
			service.getCtcRequestLetterPdf(ctx("stranger-1"), { id: "rev-1", fileObjectId: "file-1" })
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		// The file row was never read.
		expect(state.selects).toHaveLength(1)
	})
})

describe("markCtcPaidReady (release once)", () => {
	type Internals = { markCtcPaidReady: (row: Row) => Promise<boolean> }

	const awaitingPayment = () =>
		ctcRow({
			ctcStage: "approved_awaiting_payment",
			quoteAppointmentId: "quote-apt-1",
		})

	const confirmedExternalIntent = () => [
		{
			id: "pi-1",
			status: "succeeded",
			provider: "external",
			metadata: {
				details: { method: "gcash", accountName: "A", accountNumber: "1" },
				confirmedByUserId: "enp-1",
			},
			paidAt: new Date(),
		},
	]

	it("moves an approved, unpaid CTC to paid_ready once and emails the ENP once", async () => {
		const { service, internals } = makeService()
		const paid = ctcRow({ ctcStage: "paid_ready", status: "approved" })
		state.selects = [confirmedExternalIntent()]
		state.updateResult = [paid]
		const mark = (service as unknown as Internals).markCtcPaidReady.bind(service)
		await expect(mark(awaitingPayment())).resolves.toBe(true)
		// A retried payment webhook loses the conditional update: no second transition or email.
		state.selects = [confirmedExternalIntent()]
		state.updateResult = []
		await expect(mark(awaitingPayment())).resolves.toBe(false)
		expect(internals.sendCtcStepEmails).toHaveBeenCalledTimes(1)
		expect(internals.sendCtcStepEmails).toHaveBeenCalledWith("paid_ready", "rev-1")
	})

	it("refuses paid_ready without a succeeded confirmed payment intent (RON-188)", async () => {
		const { service, internals } = makeService()
		state.selects = [[]]
		const mark = (service as unknown as Internals).markCtcPaidReady.bind(service)
		await expect(mark(awaitingPayment())).resolves.toBe(false)
		expect(state.updates).toHaveLength(0)
		expect(internals.sendCtcStepEmails).not.toHaveBeenCalled()
	})

	it("ignores a CTC that is not awaiting payment", async () => {
		const { service, internals } = makeService()
		const mark = (service as unknown as Internals).markCtcPaidReady.bind(service)
		for (const stage of [
			"under_review",
			"denied",
			"paid_ready",
			"certified_released",
			"cancelled",
		]) {
			await expect(mark(ctcRow({ ctcStage: stage }))).resolves.toBe(false)
		}
		expect(state.updates).toHaveLength(0)
		expect(internals.sendCtcStepEmails).not.toHaveBeenCalled()
	})
})
