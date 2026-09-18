import { DocumentUploadLimitPaymentService } from "./document-upload-limit-payment.service"

jest.mock("@/config/env.config", () => ({
	env: {
		NODE_ENV: "test",
		TLPE_MERCHANT_ID: "m",
		TLPE_API_KEY: "k",
		TLPE_BASE_URL: "https://example.test",
		APP_URL: "https://app.test",
		API_URL: "https://api.test",
	},
}))

jest.mock("@/services/tlpe/tlpe.client", () => ({
	tlpeConfigured: () => true,
	tlpeDevTestSimulateEnabled: () => false,
	tlpeTestMode: () => true,
}))

jest.mock("@/services/tlpe/tlpe-brand-availability", () => ({
	isTlpeBrandUnavailableOnTestApi: () => false,
	tlpeBrandUnavailableMessage: () => "unavailable",
}))

jest.mock("@/services/tlpe/tlpe-callback-url", () => ({
	tlpeDocumentUploadLimitCallbackUrl: () => "https://app.test/callback",
}))

jest.mock("@/services/tlpe/tlpe-intent-sync", () => ({
	trySyncPaymentIntentFromTlpe: jest.fn(),
}))

jest.mock("@/services/tlpe/tlpe-options", () => ({
	resolveTlpePaymentOption: jest.fn(),
}))

jest.mock("@/services/tlpe/tlpe-sync-transaction-ids", () => ({
	resolveTlpeCheckoutExternalId: jest.fn(),
	extractTlpeTransactionIdFromCheckoutUrl: jest.fn(),
}))

jest.mock("@/modules/v1/appointments/lib/meeting-payment-provider", () => ({
	meetingPaymentDevSkipConfigured: () => false,
}))

jest.mock("@/modules/v1/platform-modules/lib/payments-module", () => ({
	assertPaymentsModuleEnabled: jest.fn(),
}))

jest.mock("@/modules/v1/payments/lib/payment-settlement", () => ({
	buildPaymentCaptureUpdate: jest.fn(),
	settlementFieldsForApi: () => ({}),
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
	paymentIntents: {
		id: "paymentIntents.id",
		userId: "paymentIntents.userId",
		purpose: "paymentIntents.purpose",
		status: "paymentIntents.status",
		consumedAt: "paymentIntents.consumedAt",
		paidAt: "paymentIntents.paidAt",
		createdAt: "paymentIntents.createdAt",
		metadata: "paymentIntents.metadata",
	},
	users: { id: "users.id" },
}))

const selectMock = jest.fn()
const updateMock = jest.fn()

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: (...args: unknown[]) => selectMock(...args),
		update: (...args: unknown[]) => updateMock(...args),
	},
}))

jest.mock("drizzle-orm", () => ({
	and: (...args: unknown[]) => ({ and: args }),
	desc: (col: unknown) => ({ desc: col }),
	eq: (a: unknown, b: unknown) => ({ eq: [a, b] }),
	inArray: (a: unknown, b: unknown) => ({ inArray: [a, b] }),
	isNull: (col: unknown) => ({ isNull: col }),
}))

jest.mock("@/services/tlpe/tlpe.service", () => ({
	TlpeService: class TlpeService {},
}))

jest.mock("@/modules/v1/events/events.service", () => ({
	EventsService: class EventsService {},
}))

function mockResolveSelect(rows: unknown[]) {
	const orderBy = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ orderBy })
	const from = jest.fn().mockReturnValue({ where })
	selectMock.mockReturnValueOnce({ from })
	return { from, where, orderBy }
}

function mockIntentSelect(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	selectMock.mockReturnValueOnce({ from })
	return { from, where, limit }
}

function mockUpdate() {
	const where = jest.fn().mockResolvedValue(undefined)
	const set = jest.fn().mockReturnValue({ where })
	updateMock.mockReturnValueOnce({ set })
	return { set, where }
}

describe("DocumentUploadLimitPaymentService.consumeUpgradeForRequest", () => {
	const service = new DocumentUploadLimitPaymentService({} as never, {} as never)

	beforeEach(() => {
		selectMock.mockReset()
		updateMock.mockReset()
	})

	it("returns base 15 when there is no paid intent", async () => {
		mockResolveSelect([])
		const limitMb = await service.consumeUpgradeForRequest({ userId: "user_1" })
		expect(limitMb).toBe(15)
		expect(updateMock).not.toHaveBeenCalled()
	})

	it("consumes a succeeded 25MB intent and returns 25", async () => {
		mockResolveSelect([
			{
				id: "pi_25",
				status: "succeeded",
				consumedAt: null,
				metadata: { targetLimitMb: 25, fromLimitMb: 15 },
			},
		])
		mockIntentSelect([
			{
				id: "pi_25",
				status: "succeeded",
				consumedAt: null,
				metadata: { targetLimitMb: 25, fromLimitMb: 15 },
			},
		])
		const update = mockUpdate()

		const limitMb = await service.consumeUpgradeForRequest({
			userId: "user_1",
			paymentIntentId: "pi_25",
		})

		expect(limitMb).toBe(25)
		expect(update.set).toHaveBeenCalledWith(
			expect.objectContaining({ consumedAt: expect.any(Date) })
		)
	})

	it("rejects already-consumed intents", async () => {
		mockResolveSelect([])
		mockIntentSelect([
			{
				id: "pi_used",
				status: "succeeded",
				consumedAt: new Date(),
				metadata: { targetLimitMb: 25 },
			},
		])

		await expect(
			service.consumeUpgradeForRequest({
				userId: "user_1",
				paymentIntentId: "pi_used",
			})
		).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: expect.stringMatching(/already used/i),
		})
	})

	it("rejects pending intents", async () => {
		mockResolveSelect([])
		mockIntentSelect([
			{
				id: "pi_pending",
				status: "pending",
				consumedAt: null,
				metadata: { targetLimitMb: 50 },
			},
		])

		await expect(
			service.consumeUpgradeForRequest({
				userId: "user_1",
				paymentIntentId: "pi_pending",
			})
		).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: expect.stringMatching(/not completed/i),
		})
	})
})
