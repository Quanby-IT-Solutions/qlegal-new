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

jest.mock("@/modules/v1/sub-org-tokens/lib/sub-org-token-wallet", () => ({
	atomicCreditSubOrgTokenWallet: jest.fn(),
	atomicDebitSubOrgTokenWallet: jest.fn(),
	ensureSubOrgTokenWalletTx: jest.fn(),
}))

jest.mock("@/modules/v1/warehouse-tokens/lib/token-supply-wallets", () => ({
	atomicDebitPlatformTokenWallet: jest.fn(),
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
		complianceAuditAccess: false,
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
	const service = new SubOrgTokensService(events as never, email as never)

	beforeEach(() => {
		jest.clearAllMocks()
		email.sendTransactional.mockResolvedValue(undefined)
	})

	describe("approveAllocation", () => {
		it("does not credit the sub-org when NotarioPH inventory is short", async () => {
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

			await expect(service.approveAllocation({ requestId: "alloc-1" }, "sa-1")).rejects.toMatchObject(
				{
					code: "BAD_REQUEST",
					message:
						"NotarioPH does not have enough warehouse-supplied tokens to fulfill this request. Request more tokens from the warehouse first.",
				}
			)
			expect(creditPool).not.toHaveBeenCalled()
		})
	})

	describe("allocation credit idempotency", () => {
		it("credits the pool once, then ignores a second webhook for the same intent", async () => {
			let existingLedger: { id: string }[] = []
			creditPool.mockResolvedValue({ availableTokens: 100 })
			debitPlatform.mockResolvedValue({ availableTokens: 900 })
			dbMock.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => {
				const tx = {
					select: jest.fn().mockReturnValue({
						from: jest.fn().mockReturnValue({
							where: jest.fn().mockReturnValue({
								limit: jest.fn().mockResolvedValue(existingLedger),
							}),
						}),
					}),
					insert: jest.fn(() => thenableInsert()),
					update: jest.fn().mockReturnValue({
						set: jest.fn().mockReturnValue({
							where: jest.fn().mockResolvedValue(undefined),
						}),
					}),
				}
				const result = await cb(tx)
				if ((result as { credited?: boolean }).credited) {
					existingLedger = [{ id: "ledger-1" }]
				}
				return result
			})

			const first = await service.creditFromSucceededAllocation(
				succeededAllocationIntent() as never
			)
			const second = await service.creditFromSucceededAllocation(
				succeededAllocationIntent() as never
			)

			expect(first).toEqual({ credited: true, availableTokens: 100 })
			expect(second.credited).toBe(false)
			expect(creditPool).toHaveBeenCalledTimes(1)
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
				expect.objectContaining({ userId: "enp-1", creditTokens: 10 })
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
