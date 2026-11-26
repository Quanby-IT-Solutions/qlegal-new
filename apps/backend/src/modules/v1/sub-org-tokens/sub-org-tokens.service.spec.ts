import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { atomicCreditTokenWalletAgainstDebt } from "@/modules/v1/payments/lib/atomic-balance"
import {
	atomicCreditSubOrgTokenWallet,
	atomicDebitSubOrgTokenWallet,
} from "@/modules/v1/sub-org-tokens/lib/sub-org-token-wallet"
import { SubOrgTokensService } from "@/modules/v1/sub-org-tokens/sub-org-tokens.service"
import { atomicDebitPlatformTokenWallet } from "@/modules/v1/warehouse-tokens/lib/token-supply-wallets"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		code: string
		constructor(code: string, options?: { message?: string }) {
			super(options?.message ?? code)
			this.code = code
		}
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {},
	publicAppUrl: () => "https://app.test",
	quanbyTokenBankTransferInstructions: () => ({
		bankName: "BDO",
		accountName: "Quanby Solutions Inc.",
		accountNumber: "1234567890",
		notes: "Use firm name as reference",
	}),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		transaction: jest.fn(),
	},
}))

jest.mock("@/modules/v1/payments/lib/atomic-balance", () => ({
	atomicCreditTokenWalletAgainstDebt: jest.fn(),
}))

jest.mock("@/common/session/resolve-user-workspace", () => ({
	ensureClientPersonalSubOrgId: jest.fn(async () => "personal-ws-1"),
}))

jest.mock("@/modules/v1/sub-org-tokens/lib/sub-org-token-wallet", () => ({
	atomicCreditSubOrgTokenWallet: jest.fn(),
	atomicDebitSubOrgTokenWallet: jest.fn(),
	ensureSubOrgTokenWalletTx: jest.fn(),
}))

jest.mock("@/modules/v1/warehouse-tokens/lib/token-supply-wallets", () => ({
	atomicDebitPlatformTokenWallet: jest.fn(),
}))

jest.mock("@/modules/v1/appointments/lib/meeting-payment-provider", () => ({
	meetingPaymentDevSkipConfigured: jest.fn(() => false),
}))

jest.mock("@/services/tlpe/tlpe.client", () => ({
	tlpeConfigured: jest.fn(() => true),
}))

jest.mock("@/services/tlpe/tlpe-options", () => ({
	resolveTlpePaymentOption: jest.fn(async () => ({ code: "GCASH", value: "GCash" })),
}))

jest.mock("@/services/tlpe/tlpe-brand-availability", () => ({
	isTlpeBrandUnavailableOnTestApi: jest.fn(() => false),
	tlpeBrandUnavailableMessage: jest.fn((code: string) => `${code} unavailable`),
}))

jest.mock("@/services/tlpe/tlpe-callback-url", () => ({
	tlpeSubOrgTokenAllocationCallbackUrl: jest.fn(
		(id: string) => `https://app.test/admin/tokens?payment=return&paymentIntentId=${id}`
	),
}))

jest.mock("@/services/tlpe/tlpe-sync-transaction-ids", () => ({
	extractTlpeTransactionIdFromCheckoutUrl: jest.fn(() => "gw-1"),
	resolveTlpeCheckoutExternalId: jest.fn((gw: string | null, intentId: string) => gw ?? intentId),
}))

const dbMock = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
	update: jest.Mock
	transaction: jest.Mock
}

const creditPool = atomicCreditSubOrgTokenWallet as jest.Mock
const debitPool = atomicDebitSubOrgTokenWallet as jest.Mock
const creditEnp = atomicCreditTokenWalletAgainstDebt as jest.Mock
const debitPlatform = atomicDebitPlatformTokenWallet as jest.Mock

function adminCtx(subOrgId: string, userId = "admin-1"): QlegalSessionContext {
	return {
		userId,
		sessionId: "s1",
		role: "sub_org_admin",
		subOrgIds: [subOrgId],
		adminSubOrgIds: [subOrgId],
		complianceAuditAccess: false,
		activeContext: "personal" as const,
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
	}
}

function mockSelectLimit(rows: unknown[]) {
	dbMock.select.mockReturnValueOnce({
		from: jest.fn().mockReturnValue({
			where: jest.fn().mockReturnValue({
				limit: jest.fn().mockResolvedValue(rows),
			}),
		}),
	})
}

function thenableInsert(returningRows: unknown[] = []) {
	const builder: {
		values: jest.Mock
		onConflictDoNothing: jest.Mock
		returning: jest.Mock
		then: (
			resolve: (value: unknown) => unknown,
			reject?: (reason: unknown) => unknown
		) => Promise<unknown>
	} = {
		values: jest.fn(),
		onConflictDoNothing: jest.fn(),
		returning: jest.fn().mockResolvedValue(returningRows),
		then: (resolve, reject) => Promise.resolve(undefined).then(resolve, reject),
	}
	builder.values.mockReturnValue(builder)
	builder.onConflictDoNothing.mockReturnValue(builder)
	return builder
}

function grantTx() {
	return {
		insert: jest.fn(() => thenableInsert()),
	}
}

function succeededAllocationIntent() {
	return {
		id: "pi-alloc-1",
		userId: "admin-1",
		purpose: "sub_org_token_allocation",
		status: "succeeded",
		amount: 4500,
		metadata: {
			tokensToCredit: 100,
			subOrgId: "org-a",
			allocationRequestId: "alloc-1",
		},
	}
}

describe("SubOrgTokensService", () => {
	const events = { emitToUser: jest.fn() }
	const email = { sendTransactional: jest.fn().mockResolvedValue(undefined) }
	const tlpe = {
		isConfigured: jest.fn().mockReturnValue(false),
		isTestMode: jest.fn().mockReturnValue(true),
		listPaymentBrands: jest.fn(),
		createEasyPaymentLink: jest.fn(),
	}
	const billeroo = {
		isConfigured: jest.fn().mockReturnValue(false),
		ensureCompanyForFirmRestock: jest.fn(),
		createPurchaseRequestForTokenIntent: jest.fn(),
	}
	const service = new SubOrgTokensService(
		events as never,
		email as never,
		tlpe as never,
		billeroo as never
	)

	beforeEach(() => {
		jest.clearAllMocks()
		email.sendTransactional.mockResolvedValue(undefined)
		billeroo.isConfigured.mockReturnValue(false)
	})

	describe("approveAllocation", () => {
		it("does not credit the sub-org when QLegal warehouse inventory is short", async () => {
			debitPlatform.mockResolvedValue(null)
			creditPool.mockResolvedValue({ availableTokens: 100 })
			dbMock.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => {
				const tx = {
					update: jest.fn().mockReturnValue({
						set: jest.fn().mockReturnValue({
							where: jest.fn().mockReturnValue({
								returning: jest.fn().mockResolvedValue([
									{
										id: "alloc-1",
										subOrgId: "org-a",
										requestedTokens: 100,
										status: "approved",
									},
								]),
							}),
						}),
					}),
					insert: jest.fn(() => thenableInsert()),
				}
				return cb(tx)
			})

			await expect(
				service.approveAllocation({ requestId: "alloc-1" }, "sa-1")
			).rejects.toMatchObject({
				code: "BAD_REQUEST",
				message:
					"QLegal does not have enough Qredits in the warehouse to fulfill this request. Ask Quanby ops to restock the Qredit Warehouse first.",
			})
			expect(creditPool).not.toHaveBeenCalled()
		})
	})

	describe("createAllocation", () => {
		it("rejects in-app allocation requests", async () => {
			await expect(
				service.createAllocation(adminCtx("org-a"), { requestedTokens: 100 })
			).rejects.toMatchObject({
				code: "BAD_REQUEST",
				message: expect.stringMatching(/bank account|bank transfer|AltPayNet/i),
			})
		})
	})

	describe("createRestockPurchase", () => {
		it("creates a TLPE restock checkout for the firm admin", async () => {
			const updateBuilder: {
				set: jest.Mock
				where: jest.Mock
				returning: jest.Mock
				then: (
					resolve: (value: unknown) => unknown,
					reject?: (reason: unknown) => unknown
				) => Promise<unknown>
			} = {
				set: jest.fn(),
				where: jest.fn(),
				returning: jest.fn().mockResolvedValue([
					{
						id: "pi-restock-1",
						status: "processing",
						amount: 500,
						metadata: {
							checkoutUrl: "https://pay.test/checkout",
							tokensToCredit: 10,
							subOrgId: "org-a",
							paymentBrandLabel: "GCash",
						},
					},
				]),
				then: (resolve, reject) => Promise.resolve(undefined).then(resolve, reject),
			}
			updateBuilder.set.mockReturnValue(updateBuilder)
			updateBuilder.where.mockReturnValue(updateBuilder)
			dbMock.update.mockReturnValue(updateBuilder)

			mockSelectLimit([{ email: "admin@acme.test", name: "Admin" }])
			dbMock.insert.mockReturnValue(
				thenableInsert([
					{
						id: "pi-restock-1",
						userId: "admin-1",
						amount: 500,
						status: "pending",
						purpose: "sub_org_token_allocation",
					},
				])
			)
			tlpe.createEasyPaymentLink.mockResolvedValue({
				link: "https://pay.test/checkout",
				tlpeTransactionId: "gw-1",
			})

			const result = await service.createRestockPurchase(adminCtx("org-a"), {
				amountPhp: 500,
				paymentOptionCode: "GCASH",
			})

			expect(result).toMatchObject({
				paymentIntentId: "pi-restock-1",
				checkoutUrl: "https://pay.test/checkout",
				tokensToCredit: 10,
				amountPhp: 500,
				status: "processing",
			})
			expect(tlpe.createEasyPaymentLink).toHaveBeenCalledWith(
				expect.objectContaining({
					amountPhp: 500,
					transactionId: "pi-restock-1",
				})
			)
			expect(billeroo.ensureCompanyForFirmRestock).not.toHaveBeenCalled()
		})

		it("uses Billeroo purchase-request when Billeroo is configured", async () => {
			billeroo.isConfigured.mockReturnValue(true)
			billeroo.ensureCompanyForFirmRestock.mockResolvedValue({
				companyCode: "IYD",
				companyName: "Acme Firm",
				email: "admin@acme.test",
				firstName: "Admin",
				lastName: "User",
				contact: "09171234567",
				phoneE164: "+639171234567",
			})
			billeroo.createPurchaseRequestForTokenIntent.mockResolvedValue({
				invoiceReference: "INV-000099",
				companyCode: "IYD",
				voucherCount: 10,
				voucherFee: 50,
				totalAmount: 500,
				merchantReference: "QLPIRESTOCK1",
			})

			const updateBuilder: {
				set: jest.Mock
				where: jest.Mock
				returning: jest.Mock
				then: (
					resolve: (value: unknown) => unknown,
					reject?: (reason: unknown) => unknown
				) => Promise<unknown>
			} = {
				set: jest.fn(),
				where: jest.fn(),
				returning: jest.fn().mockResolvedValue([
					{
						id: "pi-restock-b",
						status: "processing",
						amount: 500,
						billerooInvoiceReference: "INV-000099",
						metadata: {
							tokensToCredit: 10,
							subOrgId: "org-a",
							billerooInvoiceReference: "INV-000099",
							billerooPaymentEmail: "admin@acme.test",
							paymentBrandLabel: "Billeroo email invoice",
						},
					},
				]),
				then: (resolve, reject) => Promise.resolve(undefined).then(resolve, reject),
			}
			updateBuilder.set.mockReturnValue(updateBuilder)
			updateBuilder.where.mockReturnValue(updateBuilder)
			dbMock.update.mockReturnValue(updateBuilder)

			dbMock.insert.mockReturnValue(
				thenableInsert([
					{
						id: "pi-restock-b",
						userId: "admin-1",
						amount: 500,
						status: "pending",
						purpose: "sub_org_token_allocation",
						provider: "billeroo",
					},
				])
			)

			const result = await service.createRestockPurchase(adminCtx("org-a"), {
				amountPhp: 500,
			})

			expect(result).toMatchObject({
				paymentIntentId: "pi-restock-b",
				checkoutUrl: null,
				tokensToCredit: 10,
				billerooInvoiceReference: "INV-000099",
				billerooPaymentEmail: "admin@acme.test",
				selectedPaymentBrand: "Billeroo email invoice",
			})
			expect(billeroo.ensureCompanyForFirmRestock).toHaveBeenCalledWith("admin-1", "org-a")
			expect(billeroo.createPurchaseRequestForTokenIntent).toHaveBeenCalled()
			expect(tlpe.createEasyPaymentLink).not.toHaveBeenCalled()
			expect(updateBuilder.set).toHaveBeenCalledWith(
				expect.objectContaining({ billerooInvoiceReference: null })
			)
		})
	})

	describe("listRestockPaymentBrands", () => {
		it("returns billeroo checkoutMode when Billeroo is configured", async () => {
			billeroo.isConfigured.mockReturnValue(true)
			const result = await service.listRestockPaymentBrands(adminCtx("org-a"))
			expect(result).toEqual({
				integrationProcess: "easy_payment_link",
				brands: [],
				checkoutMode: "billeroo",
			})
			expect(tlpe.listPaymentBrands).not.toHaveBeenCalled()
		})
	})

	describe("creditFromSucceededAllocation", () => {
		it("credits firm inventory from a succeeded TLPE restock intent", async () => {
			debitPlatform.mockResolvedValue({ availableTokens: 900 })
			creditPool.mockResolvedValue({ availableTokens: 200 })
			mockSelectLimit([{ id: "org-a", name: "Acme Firm", ownerId: "owner-1" }])
			mockSelectLimit([{ email: "owner@acme.test", name: "Owner" }])
			dbMock.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => {
				const tx = {
					select: jest.fn().mockReturnValue({
						from: jest.fn().mockReturnValue({
							where: jest.fn().mockReturnValue({
								limit: jest.fn().mockResolvedValue([]),
							}),
						}),
					}),
					insert: jest.fn(() => thenableInsert()),
				}
				return cb(tx)
			})

			const result = await service.creditFromSucceededAllocation(
				succeededAllocationIntent() as never
			)

			expect(result).toEqual({ credited: true, availableTokens: 200 })
			expect(debitPlatform).toHaveBeenCalledWith(expect.anything(), {
				tokens: 100,
				now: expect.any(Date),
			})
			expect(creditPool).toHaveBeenCalledWith(expect.anything(), {
				subOrgId: "org-a",
				tokens: 100,
				now: expect.any(Date),
			})
			expect(events.emitToUser).toHaveBeenCalledWith(
				"admin-1",
				"sub-org-tokens:pool-updated",
				expect.objectContaining({
					subOrgId: "org-a",
					availableTokens: 200,
					paymentIntentId: "pi-alloc-1",
				})
			)
		})

		it("does not double-credit when ledger already has the payment intent", async () => {
			mockSelectLimit([{ id: "org-a", name: "Acme Firm", ownerId: "owner-1" }])
			dbMock.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => {
				const tx = {
					select: jest.fn().mockReturnValue({
						from: jest.fn().mockReturnValue({
							where: jest.fn().mockReturnValue({
								limit: jest
									.fn()
									.mockResolvedValueOnce([{ id: "ledger-1" }])
									.mockResolvedValueOnce([{ availableTokens: 200 }]),
							}),
						}),
					}),
					insert: jest.fn(() => thenableInsert()),
				}
				return cb(tx)
			})

			const result = await service.creditFromSucceededAllocation(
				succeededAllocationIntent() as never
			)

			expect(result).toEqual({ credited: false, availableTokens: 200 })
			expect(debitPlatform).not.toHaveBeenCalled()
			expect(creditPool).not.toHaveBeenCalled()
		})
	})

	describe("creditSubOrgTokens", () => {
		it("credits the firm from the QLegal warehouse pool after bank transfer", async () => {
			debitPlatform.mockResolvedValue({ availableTokens: 900 })
			creditPool.mockResolvedValue({ availableTokens: 150 })
			mockSelectLimit([{ id: "org-a", name: "Acme Firm", ownerId: "owner-1" }])
			mockSelectLimit([{ email: "owner@acme.test", name: "Owner" }])
			dbMock.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => {
				const tx = {
					insert: jest.fn(() => thenableInsert()),
				}
				return cb(tx)
			})

			await expect(
				service.creditSubOrgTokens({ subOrgId: "org-a", tokens: 50 }, "sa-1")
			).resolves.toEqual({
				ok: true,
				subOrgId: "org-a",
				subOrgName: "Acme Firm",
				tokensCredited: 50,
				availableTokens: 150,
				expectedAmountPhp: 2500,
			})
			expect(debitPlatform).toHaveBeenCalledWith(expect.anything(), {
				tokens: 50,
				now: expect.any(Date),
			})
			expect(creditPool).toHaveBeenCalledWith(expect.anything(), {
				subOrgId: "org-a",
				tokens: 50,
				now: expect.any(Date),
			})
		})

		it("does not credit when QLegal warehouse inventory is short", async () => {
			debitPlatform.mockResolvedValue(null)
			mockSelectLimit([{ id: "org-a", name: "Acme Firm", ownerId: "owner-1" }])
			dbMock.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => {
				const tx = { insert: jest.fn(() => thenableInsert()) }
				return cb(tx)
			})

			await expect(
				service.creditSubOrgTokens({ subOrgId: "org-a", tokens: 50 }, "sa-1")
			).rejects.toMatchObject({
				code: "BAD_REQUEST",
				message: expect.stringContaining("QLegal does not have enough Qredits"),
			})
			expect(creditPool).not.toHaveBeenCalled()
		})
	})

	describe("tenant isolation", () => {
		it("does not let a sub-org admin approve another org's ENP grant", async () => {
			mockSelectLimit([
				{
					id: "grant-1",
					subOrgId: "org-a",
					enpUserId: "enp-1",
					requestedTokens: 10,
					status: "pending",
				},
			])

			await expect(
				service.approveGrant(adminCtx("org-b", "admin-2"), { requestId: "grant-1" })
			).rejects.toMatchObject({
				code: "NOT_FOUND",
				message: "Grant request not found",
			})
			expect(debitPool).not.toHaveBeenCalled()
		})

		it("does not let a sub-org admin grant tokens to another org's ENP", async () => {
			mockSelectLimit([])

			await expect(
				service.directGrant(adminCtx("org-a"), { enpUserId: "enp-other", tokens: 5 })
			).rejects.toMatchObject({
				code: "FORBIDDEN",
				message: "That user is not an ENP in your sub-organization",
			})
			expect(debitPool).not.toHaveBeenCalled()
		})
	})

	describe("ENP grants", () => {
		it("debits the pool and credits the ENP wallet on approve", async () => {
			mockSelectLimit([
				{
					id: "grant-1",
					subOrgId: "org-a",
					enpUserId: "enp-1",
					requestedTokens: 10,
					status: "pending",
				},
			])
			debitPool.mockResolvedValue({ availableTokens: 90 })
			creditEnp.mockResolvedValue({
				availableTokens: 13,
				tokenDebt: 0,
				debtRepaid: 0,
				creditedToBalance: 10,
			})
			dbMock.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => cb(grantTx()))
			dbMock.update.mockReturnValue({
				set: jest.fn().mockReturnValue({
					where: jest.fn().mockResolvedValue(undefined),
				}),
			})
			mockSelectLimit([{ email: "enp@firm.ph", name: "Enp One" }])

			const result = await service.approveGrant(adminCtx("org-a"), { requestId: "grant-1" })

			expect(debitPool).toHaveBeenCalledWith(
				expect.anything(),
				expect.objectContaining({ subOrgId: "org-a", tokens: 10 })
			)
			expect(creditEnp).toHaveBeenCalledWith(
				expect.anything(),
				expect.objectContaining({
					userId: "enp-1",
					workspaceSubOrgId: "personal-ws-1",
					creditTokens: 10,
				})
			)
			expect(result).toEqual({
				ok: true,
				availableTokens: 90,
				enpAvailableTokens: 13,
			})
			expect(events.emitToUser).toHaveBeenCalledWith("enp-1", "tokens:balance-updated", {
				availableTokens: 13,
			})
		})

		it("keeps the request pending when the pool cannot cover the grant", async () => {
			mockSelectLimit([
				{
					id: "grant-1",
					subOrgId: "org-a",
					enpUserId: "enp-1",
					requestedTokens: 50,
					status: "pending",
				},
			])
			debitPool.mockResolvedValue(null)
			dbMock.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => cb(grantTx()))

			await expect(
				service.approveGrant(adminCtx("org-a"), { requestId: "grant-1" })
			).rejects.toMatchObject({
				code: "BAD_REQUEST",
				message: "Not enough tokens in the sub-organization inventory",
			})
			expect(creditEnp).not.toHaveBeenCalled()
			expect(dbMock.update).not.toHaveBeenCalled()
		})
	})
})
