import { ORPCError } from "@orpc/server"

import { splitBonusFirst } from "@/modules/v1/payments/lib/atomic-balance"

import { SPEND_QREDIT_REDEEM_FAILED_MESSAGE, TokensService } from "./tokens.service"

const envState = { BILLEROO_WALLET_SYNC_ENABLED: "true" as "true" | "false" }
jest.mock("@/config/env.config", () => ({
	env: {
		get BILLEROO_WALLET_SYNC_ENABLED() {
			return envState.BILLEROO_WALLET_SYNC_ENABLED
		},
	},
}))

type Row = Record<string, unknown>
const walletRows: Row[] = []
const existingLedger: Row[] = []
const updates: Row[] = []
const inserts: Row[] = []

function chain(result: () => unknown, onArg?: (v: Row) => void) {
	const c: Record<string, unknown> = {}
	for (const m of ["from", "where", "for", "limit", "returning", "orderBy"]) c[m] = () => c
	c.set = (v: Row) => {
		onArg?.(v)
		return c
	}
	c.values = (v: Row) => {
		onArg?.(v)
		return c
	}
	c.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
		Promise.resolve(result()).then(res, rej)
	return c
}

const tx = {
	select: (fields?: Row) => chain(() => (fields && "id" in fields ? existingLedger : walletRows)),
	update: () =>
		chain(
			() => undefined,
			v => updates.push(v)
		),
	insert: () =>
		chain(
			() => undefined,
			v => inserts.push(v)
		),
}

jest.mock("@/common/database/database.client", () => ({
	db: {
		transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
	},
}))

const creditPending = jest.fn()
const applyPostpaidDebit = jest.fn()
const debitWallet = jest.fn()
const loadSharedBonus = jest.fn(async (..._args: unknown[]) => {
	const w = walletRows[0] as { bonusTokens?: number } | undefined
	return Math.max(0, Number(w?.bonusTokens ?? 0))
})
const resolvePersonalWs = jest.fn(async (..._args: unknown[]) => "ws-1")
const recomputeShared = jest.fn(async (..._args: unknown[]) => undefined)
jest.mock("@/modules/v1/payments/lib/atomic-balance", () => ({
	...jest.requireActual("@/modules/v1/payments/lib/atomic-balance"),
	atomicCreditPurchasedTokensPending: (...a: unknown[]) => creditPending(...a),
	atomicApplyPostpaidDebit: (...a: unknown[]) => applyPostpaidDebit(...a),
	atomicDebitTokenWallet: (...a: unknown[]) => debitWallet(...a),
	loadSharedBonusTokens: (...a: unknown[]) => loadSharedBonus(...a),
	resolvePersonalWorkspaceSubOrgIdTx: (...a: unknown[]) => resolvePersonalWs(...a),
	recomputeAvailableWithSharedBonus: (...a: unknown[]) => recomputeShared(...a),
}))

const postpaidActive = jest.fn(async () => false)
jest.mock("@/modules/v1/postpaid/lib/postpaid-status", () => ({
	...jest.requireActual("@/modules/v1/postpaid/lib/postpaid-status"),
	isPostpaidActive: (...a: unknown[]) => postpaidActive(...(a as [])),
	loadPostpaidWalletStatus: jest.fn(async () => {
		const active = await postpaidActive()
		return {
			moduleEnabled: active,
			isEnp: true,
			suspended: false,
			active,
			unbilledTokens: 0,
			suspendedAt: null,
			hasCustomLimit: false,
			limitWarnedAt: null,
			creditLimitTokens: 1000,
			outstandingTokens: 0,
			remainingTokens: 1000,
			nearLimit: false,
			atLimit: false,
		}
	}),
}))

jest.mock("@/services/billeroo/billeroo-vouchers", () => ({
	BILLEROO_REDEEM_OK_STATUS: "OK.00.00",
	billerooInquireRedeem: jest.fn(),
	billerooRedeemVouchers: jest.fn(),
	billerooVoucherCount: jest.fn(),
	billerooRedeemReference: (id: string, type: string) => `QL-${id}-${type}`,
}))

type Internals = {
	loadWalletBuckets: jest.Mock
	personalBillerooCompanyCode: jest.Mock
	billerooVoucherCountCached: jest.Mock
	redeemQreditsOnBilleroo: jest.Mock
	redeemSessionQreditsOnBilleroo: jest.Mock
	prepareSessionChargeWithoutRedeem: jest.Mock
	syncWalletWithBilleroo: jest.Mock
	emitBalance: jest.Mock
	creditBillerooPurchasePending: (intent: unknown, ws: string, tokens: number) => Promise<unknown>
}

function makeService(configured = true) {
	const billeroo = { isConfigured: () => configured }
	const events = { emitToUser: jest.fn() }
	const svc = new TokensService({} as never, billeroo as never, events as never, {} as never)
	const internals = svc as unknown as Internals
	internals.loadWalletBuckets = jest.fn()
	internals.personalBillerooCompanyCode = jest.fn(async () => "X6G")
	internals.billerooVoucherCountCached = jest.fn()
	return { svc, internals, events }
}

const WALLET = { availableTokens: 3, tokenDebt: 0, bonusTokens: 3, purchasedTokens: 110 }

beforeEach(() => {
	walletRows.length = 0
	existingLedger.length = 0
	updates.length = 0
	inserts.length = 0
	envState.BILLEROO_WALLET_SYNC_ENABLED = "true"
	creditPending.mockReset()
	applyPostpaidDebit.mockReset()
	debitWallet.mockReset()
	loadSharedBonus.mockClear()
	resolvePersonalWs.mockClear()
	resolvePersonalWs.mockResolvedValue("ws-1")
	recomputeShared.mockClear()
	postpaidActive.mockReset()
	postpaidActive.mockResolvedValue(false)
})

describe("splitBonusFirst", () => {
	it("spends bonus first, then purchased", () => {
		expect(splitBonusFirst(3, 2)).toEqual({ fromBonus: 2, fromPurchased: 0 })
		expect(splitBonusFirst(3, 5)).toEqual({ fromBonus: 3, fromPurchased: 2 })
		expect(splitBonusFirst(0, 4)).toEqual({ fromBonus: 0, fromPurchased: 4 })
		expect(splitBonusFirst(-1, 2.9)).toEqual({ fromBonus: 0, fromPurchased: 2.9 })
	})
})

describe("TokensService.syncWalletWithBilleroo", () => {
	it("keeps paid-but-unapproved Qredits pending while Billeroo shows 0", async () => {
		const { svc, internals } = makeService()
		internals.loadWalletBuckets.mockResolvedValue(WALLET)
		internals.billerooVoucherCountCached.mockResolvedValue(0)
		walletRows.push({ ...WALLET })

		await expect(svc.syncWalletWithBilleroo("enp-1", "ws-1")).resolves.toEqual({
			availableTokens: 3,
			tokenDebt: 0,
			bonusTokens: 3,
			pendingApprovalTokens: 110,
			billerooAvailableVouchers: 0,
		})
		expect(updates).toHaveLength(0)
		expect(inserts).toHaveLength(0)
	})

	it("moves approved vouchers into the balance and writes a billeroo_sync row", async () => {
		const { svc, internals, events } = makeService()
		internals.loadWalletBuckets.mockResolvedValue(WALLET)
		internals.billerooVoucherCountCached.mockResolvedValue(100)
		walletRows.push({ ...WALLET })

		await expect(
			svc.syncWalletWithBilleroo("enp-1", "ws-1", { fresh: true })
		).resolves.toMatchObject({
			availableTokens: 103,
			pendingApprovalTokens: 10,
			billerooAvailableVouchers: 100,
		})
		expect(internals.billerooVoucherCountCached).toHaveBeenCalledWith("X6G", true)
		expect(updates.some(u => u.purchasedTokens === 110)).toBe(true)
		expect(updates.some(u => u.availableTokens === 103)).toBe(true)
		expect(inserts[0]).toMatchObject({
			amountTokens: 100,
			balanceAfterTokens: 103,
			entryType: "billeroo_sync",
		})
		expect(events.emitToUser).toHaveBeenCalledWith(
			"enp-1",
			"tokens:balance-updated",
			expect.objectContaining({ availableTokens: 103, reason: "billeroo_sync" })
		)
	})

	it("raises purchased Qredits when Billeroo shows more than recorded locally", async () => {
		const { svc, internals } = makeService()
		const wallet = { availableTokens: 13, tokenDebt: 0, bonusTokens: 3, purchasedTokens: 10 }
		internals.loadWalletBuckets.mockResolvedValue(wallet)
		internals.billerooVoucherCountCached.mockResolvedValue(25)
		walletRows.push({ ...wallet })

		await expect(svc.syncWalletWithBilleroo("enp-1", "ws-1")).resolves.toMatchObject({
			availableTokens: 28,
			pendingApprovalTokens: 0,
		})
		expect(updates.some(u => u.purchasedTokens === 25)).toBe(true)
		expect(updates.some(u => u.availableTokens === 28)).toBe(true)
	})

	it("returns the stored balance when the Billeroo count fails", async () => {
		const { svc, internals } = makeService()
		internals.loadWalletBuckets.mockResolvedValue({ ...WALLET, availableTokens: 50 })
		internals.billerooVoucherCountCached.mockRejectedValue(new Error("403"))

		await expect(svc.syncWalletWithBilleroo("enp-1", "ws-1")).resolves.toEqual({
			availableTokens: 50,
			tokenDebt: 0,
			bonusTokens: 3,
			pendingApprovalTokens: 63,
			billerooAvailableVouchers: null,
		})
		expect(updates).toHaveLength(0)
	})

	it("skips firm workspaces and unconfigured Billeroo", async () => {
		const firm = makeService()
		firm.internals.loadWalletBuckets.mockResolvedValue(WALLET)
		firm.internals.personalBillerooCompanyCode.mockResolvedValue(null)
		await expect(firm.svc.syncWalletWithBilleroo("enp-1", "firm-ws")).resolves.toMatchObject({
			availableTokens: 3,
			billerooAvailableVouchers: null,
		})
		expect(firm.internals.billerooVoucherCountCached).not.toHaveBeenCalled()

		const off = makeService(false)
		off.internals.loadWalletBuckets.mockResolvedValue(WALLET)
		await off.svc.syncWalletWithBilleroo("enp-1", "ws-1")
		expect(off.internals.personalBillerooCompanyCode).not.toHaveBeenCalled()
	})

	it("skips DB mutations when BILLEROO_WALLET_SYNC_ENABLED is off", async () => {
		envState.BILLEROO_WALLET_SYNC_ENABLED = "false"
		const { svc, internals } = makeService()
		internals.loadWalletBuckets.mockResolvedValue(WALLET)
		internals.billerooVoucherCountCached.mockResolvedValue(100)
		walletRows.push({ ...WALLET })

		await expect(svc.syncWalletWithBilleroo("enp-1", "ws-1", { fresh: true })).resolves.toEqual({
			availableTokens: 3,
			tokenDebt: 0,
			bonusTokens: 3,
			pendingApprovalTokens: 110,
			billerooAvailableVouchers: null,
		})
		expect(internals.billerooVoucherCountCached).not.toHaveBeenCalled()
		expect(updates).toHaveLength(0)
		expect(inserts).toHaveLength(0)
	})
})

describe("Billeroo generate webhook credit", () => {
	const intent = { id: "pi-1", userId: "enp-1", amount: "800", provider: "billeroo" }

	it("adds the purchase to pending Qredits, not the available balance", async () => {
		const { internals } = makeService()
		creditPending.mockResolvedValue({ availableTokens: 3, tokenDebt: 0, purchasedTokens: 120 })
		internals.syncWalletWithBilleroo = jest.fn(async () => ({
			availableTokens: 3,
			tokenDebt: 0,
			bonusTokens: 3,
			pendingApprovalTokens: 10,
			billerooAvailableVouchers: 110,
		}))

		await expect(internals.creditBillerooPurchasePending(intent, "ws-1", 10)).resolves.toEqual({
			credited: true,
			availableTokens: 3,
			tokenDebt: 0,
		})
		expect(creditPending).toHaveBeenCalledWith(
			tx,
			expect.objectContaining({ userId: "enp-1", workspaceSubOrgId: "ws-1", creditTokens: 10 })
		)
		expect(inserts[0]).toMatchObject({
			amountTokens: 10,
			entryType: "purchase",
			paymentIntentId: "pi-1",
			metadata: expect.objectContaining({ pendingApproval: true }),
		})
		expect(internals.syncWalletWithBilleroo).toHaveBeenCalledWith("enp-1", "ws-1", { fresh: true })
	})

	it("does not credit the same intent twice", async () => {
		const { internals } = makeService()
		existingLedger.push({ id: "l1" })
		internals.syncWalletWithBilleroo = jest.fn(async () => ({
			availableTokens: 3,
			tokenDebt: 0,
			bonusTokens: 3,
			pendingApprovalTokens: 0,
			billerooAvailableVouchers: null,
		}))
		await expect(
			internals.creditBillerooPurchasePending(intent, "ws-1", 10)
		).resolves.toMatchObject({ credited: false })
		expect(creditPending).not.toHaveBeenCalled()
	})
})

describe("Bonus-first Billeroo redeem", () => {
	it("session charge redeems only the part not covered by the ENP's bonus", async () => {
		const { svc, internals } = makeService()
		internals.prepareSessionChargeWithoutRedeem = jest.fn(async () => ({
			appointmentId: "apt-1",
			row: { enpUserId: "enp-1" },
			workspaceSubOrgId: "ws-1",
			computed: {
				alreadyCharged: false,
				debits: [
					{ userId: "enp-1", amountTokens: 4, entryType: "session_fee" },
					{ userId: "enp-1", amountTokens: 1, entryType: "session_livekit" },
				],
			},
			redeem: null,
		}))
		internals.loadWalletBuckets.mockResolvedValue({ ...WALLET, bonusTokens: 2 })
		internals.redeemSessionQreditsOnBilleroo = jest.fn(async () => ({ transactionReference: "R" }))

		const prepared = await svc.prepareSessionCharge("apt-1")
		expect(internals.redeemSessionQreditsOnBilleroo).toHaveBeenCalledWith({
			appointmentId: "apt-1",
			enpUserId: "enp-1",
			workspaceSubOrgId: "ws-1",
			voucherCount: 3,
		})
		expect(prepared?.bonusTokensUsed).toBe(2)
	})

	it("skips the redeem when bonus covers the whole session", async () => {
		const { svc, internals } = makeService()
		internals.prepareSessionChargeWithoutRedeem = jest.fn(async () => ({
			appointmentId: "apt-1",
			row: { enpUserId: "enp-1" },
			workspaceSubOrgId: "ws-1",
			computed: {
				alreadyCharged: false,
				debits: [{ userId: "enp-1", amountTokens: 2, entryType: "session_fee" }],
			},
			redeem: null,
		}))
		internals.loadWalletBuckets.mockResolvedValue(WALLET)
		internals.redeemSessionQreditsOnBilleroo = jest.fn(async () => null)

		await svc.prepareSessionCharge("apt-1")
		expect(internals.redeemSessionQreditsOnBilleroo).toHaveBeenCalledWith(
			expect.objectContaining({ voucherCount: 0 })
		)
	})

	it("non-session spends redeem the non-bonus part with a per-spend reference", async () => {
		const { svc, internals } = makeService()
		internals.loadWalletBuckets.mockResolvedValue({
			availableTokens: 5,
			tokenDebt: 0,
			bonusTokens: 0,
			purchasedTokens: 5,
		})
		internals.redeemQreditsOnBilleroo = jest.fn(async () => ({ transactionReference: "R" }))

		await expect(
			svc.redeemNonBonusQreditsOnBilleroo({
				userId: "enp-1",
				workspaceSubOrgId: "ws-1",
				tokens: 1,
				referenceId: "apt-1:0",
				entryType: "ren_reschedule",
			})
		).resolves.toEqual({ redeem: { transactionReference: "R" }, fromBonus: 0, voucherCount: 1 })
		expect(internals.redeemQreditsOnBilleroo).toHaveBeenCalledWith(
			expect.objectContaining({
				transactionReference: "QL-apt-1:0-ren_reschedule",
				voucherCount: 1,
				refusedMessage: SPEND_QREDIT_REDEEM_FAILED_MESSAGE,
			})
		)
	})

	it("non-session spends use bonus without redeeming, and never redeem without local balance", async () => {
		const { svc, internals } = makeService()
		internals.redeemQreditsOnBilleroo = jest.fn()
		internals.loadWalletBuckets.mockResolvedValueOnce(WALLET)
		await expect(
			svc.redeemNonBonusQreditsOnBilleroo({
				userId: "enp-1",
				workspaceSubOrgId: "ws-1",
				tokens: 1,
				referenceId: "act-1:none",
				entryType: "storage_upgrade",
			})
		).resolves.toEqual({ redeem: null, fromBonus: 1, voucherCount: 0 })

		internals.loadWalletBuckets.mockResolvedValueOnce({
			availableTokens: 0,
			tokenDebt: 0,
			bonusTokens: 0,
			purchasedTokens: 10,
		})
		await expect(
			svc.redeemNonBonusQreditsOnBilleroo({
				userId: "enp-1",
				workspaceSubOrgId: "ws-1",
				tokens: 1,
				referenceId: "act-1:none",
				entryType: "storage_upgrade",
			})
		).resolves.toMatchObject({ redeem: null, voucherCount: 0 })
		expect(internals.redeemQreditsOnBilleroo).not.toHaveBeenCalled()
	})
})

describe("Postpaid spends", () => {
	const PREPARED = {
		appointmentId: "apt-1",
		row: { enpUserId: "enp-1" },
		workspaceSubOrgId: "ws-1",
		computed: {
			alreadyCharged: false,
			debits: [{ userId: "enp-1", amountTokens: 10, entryType: "session_fee" }],
		},
		redeem: null,
	}

	it("session charge uses free/bonus cover only and skips purchased redeem", async () => {
		postpaidActive.mockResolvedValue(true)
		const { svc, internals } = makeService()
		internals.prepareSessionChargeWithoutRedeem = jest.fn(async () => PREPARED)
		internals.loadWalletBuckets.mockResolvedValue({
			availableTokens: 5,
			tokenDebt: 0,
			bonusTokens: 2,
			purchasedTokens: 3,
		})
		internals.redeemSessionQreditsOnBilleroo = jest.fn(async () => ({ transactionReference: "R" }))

		const prepared = await svc.prepareSessionCharge("apt-1")
		expect(internals.redeemSessionQreditsOnBilleroo).not.toHaveBeenCalled()
		expect(prepared?.redeem).toBeNull()
		expect(prepared?.postpaid).toEqual({ maxFromBalance: 2 })
	})

	it("session charge still caps at bonus when purchased inventory exists", async () => {
		postpaidActive.mockResolvedValue(true)
		const { svc, internals } = makeService()
		internals.prepareSessionChargeWithoutRedeem = jest.fn(async () => PREPARED)
		internals.loadWalletBuckets.mockResolvedValue({
			availableTokens: 5,
			tokenDebt: 0,
			bonusTokens: 2,
			purchasedTokens: 3,
		})

		const prepared = await svc.prepareSessionCharge("apt-1")
		expect(prepared?.redeem).toBeNull()
		expect(prepared?.postpaid).toEqual({ maxFromBalance: 2 })
	})

	it("prepaid wallets still redeem the whole non-bonus part (and throw when refused)", async () => {
		const { svc, internals } = makeService()
		internals.prepareSessionChargeWithoutRedeem = jest.fn(async () => PREPARED)
		internals.loadWalletBuckets.mockResolvedValue({
			availableTokens: 5,
			tokenDebt: 0,
			bonusTokens: 2,
			purchasedTokens: 3,
		})
		internals.redeemSessionQreditsOnBilleroo = jest.fn(async () => {
			throw new ORPCError("PRECONDITION_FAILED", { message: "not approved" })
		})
		await expect(svc.prepareSessionCharge("apt-1")).rejects.toThrow("not approved")
		expect(internals.redeemSessionQreditsOnBilleroo).toHaveBeenCalledWith(
			expect.objectContaining({ voucherCount: 8 })
		)
	})

	it("non-session postpaid spend with an empty balance skips Billeroo entirely", async () => {
		postpaidActive.mockResolvedValue(true)
		const { svc, internals } = makeService()
		internals.loadWalletBuckets.mockResolvedValue({
			availableTokens: 0,
			tokenDebt: 0,
			bonusTokens: 0,
			purchasedTokens: 0,
		})
		internals.redeemQreditsOnBilleroo = jest.fn()

		await expect(
			svc.prepareEnpSpend({
				userId: "enp-1",
				workspaceSubOrgId: "ws-1",
				tokens: 1,
				referenceId: "apt-1:0",
				entryType: "ren_reschedule",
			})
		).resolves.toEqual({ postpaid: true, redeem: null, fromBonus: 0, maxFromBalance: 0 })
		expect(internals.redeemQreditsOnBilleroo).not.toHaveBeenCalled()
	})

	it("applyEnpSpendTx routes postpaid plans to the postpaid debit and prepaid plans to the strict debit", async () => {
		const { svc } = makeService()
		const ensure = jest.fn()
		;(svc as unknown as { ensureWalletTx: jest.Mock }).ensureWalletTx = ensure
		applyPostpaidDebit.mockResolvedValue({
			availableTokens: 0,
			tokenDebt: 0,
			debitedFromBalance: 1,
			postpaidTokens: 2,
		})
		const input = { userId: "enp-1", workspaceSubOrgId: "ws-1", tokens: 3, now: new Date() }

		await expect(
			svc.applyEnpSpendTx(
				tx as never,
				{ postpaid: true, redeem: null, fromBonus: 1, maxFromBalance: 1 },
				input
			)
		).resolves.toMatchObject({ debitedFromBalance: 1, postpaidTokens: 2 })
		expect(applyPostpaidDebit).toHaveBeenCalledWith(
			tx,
			expect.objectContaining({ tokens: 3, maxFromBalance: 1 })
		)

		debitWallet.mockResolvedValue(null)
		await expect(
			svc.applyEnpSpendTx(
				tx as never,
				{ postpaid: false, redeem: null, fromBonus: 0, maxFromBalance: null },
				input
			)
		).resolves.toBeNull()
	})

	it("sync settles paid postpaid statements before counting vouchers", async () => {
		const { svc, internals } = makeService()
		const order: string[] = []
		svc.registerPostpaidSettler({
			syncPostpaidLimitWarning: jest.fn(async () => {}),
			settlePaidStatementsForWallet: jest.fn(async () => {
				order.push("settle")
			}),
			settleExternalBankPayment: jest.fn(async () => {}),
		})
		internals.loadWalletBuckets.mockResolvedValue(WALLET)
		internals.billerooVoucherCountCached.mockImplementation(async () => {
			order.push("count")
			return 0
		})
		walletRows.push({ ...WALLET })

		await svc.syncWalletWithBilleroo("enp-1", "ws-1")
		expect(order).toEqual(["settle", "count"])
	})
})
