import { readFileSync } from "node:fs"
import { join } from "node:path"

import { ExternalTokenPurchaseService } from "./external-token-purchase.service"
import { TokensService } from "./tokens.service"

jest.mock("@/config/env.config", () => ({ env: {} }))

type Row = Record<string, unknown>
/** Rows returned by successive `select` calls (FIFO). */
const selectResults: Row[][] = []
const updates: Row[] = []
const inserts: Row[] = []
let returningRow: Row | null = null

function chain(result: () => unknown, onArg?: (v: Row) => void) {
	const c: Record<string, unknown> = {}
	for (const m of ["from", "where", "for", "limit", "orderBy", "leftJoin", "offset"]) {
		c[m] = () => c
	}
	c.set = (v: Row) => {
		onArg?.(v)
		return c
	}
	c.values = (v: Row) => {
		onArg?.(v)
		return c
	}
	c.returning = () => chain(() => (returningRow ? [returningRow] : []))
	c.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
		Promise.resolve(result()).then(res, rej)
	return c
}

const fakeDb = {
	select: () => chain(() => selectResults.shift() ?? []),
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
	transaction: async (fn: (t: unknown) => unknown) => fn(fakeDb),
}

jest.mock("@/common/database/database.client", () => ({
	get db() {
		return fakeDb
	},
}))

const creditAgainstDebt = jest.fn()
const creditPending = jest.fn()
jest.mock("@/modules/v1/payments/lib/atomic-balance", () => ({
	...jest.requireActual("@/modules/v1/payments/lib/atomic-balance"),
	atomicCreditTokenWalletAgainstDebt: (...a: unknown[]) => creditAgainstDebt(...a),
	atomicCreditPurchasedTokensPending: (...a: unknown[]) => creditPending(...a),
}))

jest.mock("@/modules/v1/sub-org-tokens/lib/firm-enp-token-scope", () => ({
	assertFirmEnpCannotSelfPurchase: jest.fn(async () => undefined),
}))
jest.mock("@/modules/v1/platform-modules/lib/token-purchase-module", () => ({
	assertTokenPurchaseModuleEnabled: jest.fn(async () => undefined),
}))
jest.mock("./lib/token-purchase-supplement", () => ({
	assertAndRecordTokenPurchaseSupplementAcknowledgement: jest.fn(async () => undefined),
}))

const NOW = new Date("2026-10-13T08:00:00.000Z")

function intent(overrides: Row = {}, metadata: Row = {}): Row {
	return {
		id: "pi-1",
		userId: "enp-1",
		amount: 500,
		currency: "PHP",
		status: "processing",
		purpose: "token_purchase",
		provider: "external",
		metadata: {
			tokensToCredit: 10,
			workspaceSubOrgId: "ws-1",
			proofFileObjectId: "file-1",
			...metadata,
		},
		paidAt: null,
		createdAt: NOW,
		updatedAt: NOW,
		...overrides,
	}
}

function makeReviewService() {
	const tokens = {
		creditFromSucceededPurchase: jest.fn(async () => ({
			credited: true,
			availableTokens: 10,
			tokenDebt: 0,
		})),
		settlePostpaidExternalPayment: jest.fn(),
		emitPurchaseUpdate: jest.fn(async () => undefined),
		purchaseStatusForRow: jest.fn(async (_ctx: unknown, row: Row) => ({ id: row.id })),
	}
	const files = { getSignedDownloadUrlById: jest.fn(async () => ({ url: "https://signed" })) }
	const svc = new ExternalTokenPurchaseService(tokens as never, files as never)
	return { svc, tokens, files }
}

const ENP_CTX = { userId: "enp-1", role: "enp" } as never

beforeEach(() => {
	selectResults.length = 0
	updates.length = 0
	inserts.length = 0
	returningRow = null
	creditAgainstDebt.mockReset()
	creditPending.mockReset()
})

describe("ExternalTokenPurchaseService.adminConfirm", () => {
	it("marks the transfer succeeded and credits the Qredits once", async () => {
		const { svc, tokens } = makeReviewService()
		selectResults.push([intent()], [{ name: "Juan", email: "juan@example.com" }])
		returningRow = intent({ status: "succeeded", paidAt: NOW })

		const result = await svc.adminConfirm("pi-1", "admin-1")

		expect(updates[0]).toMatchObject({ status: "succeeded" })
		expect(updates[0]?.metadata).toMatchObject({ confirmedByUserId: "admin-1" })
		expect(tokens.creditFromSucceededPurchase).toHaveBeenCalledTimes(1)
		expect(tokens.creditFromSucceededPurchase).toHaveBeenCalledWith(returningRow)
		expect(result).toMatchObject({ proofStatus: "confirmed", tokensToCredit: 10, enpName: "Juan" })
	})

	it("requires the amount received for postpaid statement transfers", async () => {
		const { svc, tokens } = makeReviewService()
		tokens.settlePostpaidExternalPayment = jest.fn(async () => undefined)
		selectResults.push([
			intent({ purpose: "postpaid_statement" }, { tokensToCredit: 2, statementAmountPhp: 100 }),
		])

		await expect(svc.adminConfirm("pi-1", "admin-1")).rejects.toThrow(
			"Enter the amount received from the bank transfer"
		)
		expect(tokens.settlePostpaidExternalPayment).not.toHaveBeenCalled()
		expect(tokens.creditFromSucceededPurchase).not.toHaveBeenCalled()
	})

	it("records pesos toward a postpaid statement instead of crediting Qredits", async () => {
		const { svc, tokens } = makeReviewService()
		tokens.settlePostpaidExternalPayment = jest.fn(async () => undefined)
		selectResults.push(
			[intent({ purpose: "postpaid_statement", amount: 40 }, { tokensToCredit: 2 })],
			[{ name: "Juan", email: "juan@example.com" }]
		)
		returningRow = intent(
			{ purpose: "postpaid_statement", status: "succeeded", amount: 25, paidAt: NOW },
			{ tokensToCredit: 2, amountReceivedPhp: 25 }
		)

		const result = await svc.adminConfirm("pi-1", "admin-1", 25)

		expect(tokens.settlePostpaidExternalPayment).toHaveBeenCalledWith("pi-1", "admin-1", 25)
		expect(tokens.creditFromSucceededPurchase).not.toHaveBeenCalled()
		expect(updates[0]).toMatchObject({
			status: "succeeded",
			amount: 25,
			metadata: expect.objectContaining({ amountReceivedPhp: 25 }),
		})
		expect(result).toMatchObject({ kind: "postpaid_statement", amountPhp: 25 })
	})

	it("refuses transfers that aren't under review", async () => {
		const { svc, tokens } = makeReviewService()
		selectResults.push([intent({ status: "pending" }, { proofFileObjectId: null })])

		await expect(svc.adminConfirm("pi-1", "admin-1")).rejects.toThrow("has not submitted proof")
		expect(updates).toHaveLength(0)
		expect(tokens.creditFromSucceededPurchase).not.toHaveBeenCalled()
	})
})

describe("ExternalTokenPurchaseService.adminReject", () => {
	it("sends the transfer back to pending with the reason and notifies the ENP", async () => {
		const { svc, tokens } = makeReviewService()
		selectResults.push([intent()], [{ name: "Juan", email: "juan@example.com" }])
		returningRow = intent(
			{ status: "pending" },
			{ proofFileObjectId: null, rejectionReason: "Reference not found" }
		)

		const result = await svc.adminReject("pi-1", "Reference not found", "admin-1")

		expect(updates[0]).toMatchObject({ status: "pending" })
		expect(updates[0]?.metadata).toMatchObject({
			rejectionReason: "Reference not found",
			rejectedByUserId: "admin-1",
			proofFileObjectId: null,
		})
		expect(tokens.emitPurchaseUpdate).toHaveBeenCalledWith(returningRow)
		expect(tokens.creditFromSucceededPurchase).not.toHaveBeenCalled()
		expect(result.proofStatus).toBe("rejected")
	})
})

describe("ExternalTokenPurchaseService.submitProof", () => {
	it("requires the ENP's own qredit_purchase_proof upload", async () => {
		const { svc } = makeReviewService()
		selectResults.push([])

		await expect(
			svc.submitProof(ENP_CTX, {
				paymentIntentId: "pi-1",
				proofFileObjectId: "file-x",
				referenceNo: "REF",
			})
		).rejects.toThrow("Upload your proof of payment first")
		expect(updates).toHaveLength(0)
	})

	it("moves the ENP's pending purchase to processing", async () => {
		const { svc } = makeReviewService()
		selectResults.push(
			[{ id: "file-1" }],
			[intent({ status: "pending" }, { proofFileObjectId: null })]
		)
		returningRow = intent()

		await svc.submitProof(ENP_CTX, {
			paymentIntentId: "pi-1",
			proofFileObjectId: "file-1",
			referenceNo: "REF-9",
		})

		expect(updates[0]).toMatchObject({ status: "processing" })
		expect(updates[0]?.metadata).toMatchObject({
			proofFileObjectId: "file-1",
			referenceNo: "REF-9",
		})
	})

	it("hides other ENPs' purchases", async () => {
		const { svc } = makeReviewService()
		selectResults.push([{ id: "file-1" }], [intent({ status: "pending", userId: "enp-2" })])

		await expect(
			svc.submitProof(ENP_CTX, {
				paymentIntentId: "pi-1",
				proofFileObjectId: "file-1",
				referenceNo: "REF-9",
			})
		).rejects.toThrow("not found")
	})
})

describe("ExternalTokenPurchaseService.getProofUrl", () => {
	it("lets a super admin open any ENP's proof", async () => {
		const { svc, files } = makeReviewService()
		selectResults.push([intent({ userId: "enp-2" })], [{ mime: "image/png" }])

		const result = await svc.getProofUrl(
			{ userId: "admin-1", role: "super_admin" } as never,
			"pi-1"
		)

		expect(files.getSignedDownloadUrlById).toHaveBeenCalledWith("file-1", 300, {
			viewerUserId: "admin-1",
		})
		expect(result).toEqual({ url: "https://signed", mimeType: "image/png" })
	})

	it("lets accounting open any ENP's proof", async () => {
		const { svc, files } = makeReviewService()
		selectResults.push([intent({ userId: "enp-2" })], [{ mime: "image/png" }])

		const result = await svc.getProofUrl(
			{ userId: "accounting-1", role: "accounting" } as never,
			"pi-1"
		)

		expect(files.getSignedDownloadUrlById).toHaveBeenCalledWith("file-1", 300, {
			viewerUserId: "accounting-1",
		})
		expect(result).toEqual({ url: "https://signed", mimeType: "image/png" })
	})

	it("hides another ENP's proof from a regular user", async () => {
		const { svc } = makeReviewService()
		selectResults.push([intent({ userId: "enp-2" })])

		await expect(svc.getProofUrl(ENP_CTX, "pi-1")).rejects.toThrow("not found")
	})
})

describe("TokensService external purchases", () => {
	function makeTokensService() {
		const billeroo = {
			isConfigured: () => true,
			ensureCompanyForEnp: jest.fn(),
			createPurchaseRequestForTokenIntent: jest.fn(),
		}
		const tlpe = { createEasyPaymentLink: jest.fn() }
		const events = { emitToUser: jest.fn() }
		const svc = new TokensService(tlpe as never, billeroo as never, events as never, {} as never)
		const internals = svc as unknown as Record<string, jest.Mock>
		internals.workspaceFromCtx = jest.fn(async () => "ws-1")
		internals.workspaceFromIntentMetadata = jest.fn(async () => "ws-1")
		internals.ensureWalletTx = jest.fn(async () => undefined)
		internals.loadWalletStateTx = jest.fn(async () => ({ availableTokens: 0, tokenDebt: 0 }))
		internals.loadWalletState = jest.fn(async () => ({ availableTokens: 10, tokenDebt: 0 }))
		internals.emitBalance = jest.fn()
		return { svc, billeroo, tlpe }
	}

	it("creates a pending bank-transfer intent without calling Billeroo or AltPayNet", async () => {
		const { svc, billeroo, tlpe } = makeTokensService()
		selectResults.push([{ commissionCertificateStatus: "approved" }])
		selectResults.push([])
		returningRow = intent({ status: "pending" }, { proofFileObjectId: null })

		const result = await svc.createPurchase(
			{ userId: "enp-1", activeContext: "personal" } as never,
			{ amountPhp: 500, channel: "external" }
		)

		expect(billeroo.ensureCompanyForEnp).not.toHaveBeenCalled()
		expect(billeroo.createPurchaseRequestForTokenIntent).not.toHaveBeenCalled()
		expect(tlpe.createEasyPaymentLink).not.toHaveBeenCalled()
		expect(inserts[0]).toMatchObject({
			provider: "external",
			status: "pending",
			purpose: "token_purchase",
			amount: 500,
		})
		expect(result).toMatchObject({
			status: "pending",
			tokensToCredit: 10,
			checkoutUrl: null,
			selectedPaymentBrand: "Bank transfer to Quanby",
			externalPayment: { proofStatus: "awaiting_proof" },
		})
	})

	it("blocks a new bank transfer while one is under review", async () => {
		const { svc } = makeTokensService()
		selectResults.push([{ commissionCertificateStatus: "approved" }])
		selectResults.push([{ id: "pi-under-review" }])

		await expect(
			svc.createPurchase({ userId: "enp-1", activeContext: "personal" } as never, {
				amountPhp: 500,
				channel: "external",
			})
		).rejects.toThrow("still being reviewed")
		expect(inserts).toHaveLength(0)
	})

	it("credits a confirmed bank transfer to spendable Qredits, not Billeroo pending", async () => {
		const { svc } = makeTokensService()
		creditAgainstDebt.mockResolvedValue({
			availableTokens: 10,
			tokenDebt: 0,
			debtRepaid: 0,
			creditedToBalance: 10,
		})
		selectResults.push([])

		const result = await svc.creditFromSucceededPurchase(intent({ status: "succeeded" }) as never)

		expect(creditPending).not.toHaveBeenCalled()
		expect(creditAgainstDebt).toHaveBeenCalledWith(
			fakeDb,
			expect.objectContaining({ userId: "enp-1", workspaceSubOrgId: "ws-1", creditTokens: 10 })
		)
		expect(inserts[0]).toMatchObject({ entryType: "purchase", paymentIntentId: "pi-1" })
		expect(result.credited).toBe(true)
	})

	it("doesn't credit the same transfer twice", async () => {
		const { svc } = makeTokensService()
		selectResults.push([{ id: "ledger-1" }])

		const result = await svc.creditFromSucceededPurchase(intent({ status: "succeeded" }) as never)

		expect(creditAgainstDebt).not.toHaveBeenCalled()
		expect(result.credited).toBe(false)
	})
})

describe("TokensService AltPayNet cleanup", () => {
	const source = readFileSync(join(__dirname, "tokens.service.ts"), "utf8")
	const createPurchase = source.slice(
		source.indexOf("async createPurchase("),
		source.indexOf("private async createExternalPurchase(")
	)

	it("branches to bank transfer before any Billeroo or AltPayNet work", () => {
		expect(createPurchase.indexOf("this.createExternalPurchase(")).toBeGreaterThan(0)
		expect(createPurchase.indexOf("this.createExternalPurchase(")).toBeLessThan(
			createPurchase.indexOf("this.billeroo.isConfigured()")
		)
	})

	it("never cancels a bank transfer when starting an AltPayNet checkout", () => {
		const cancels = createPurchase.split('.set({ status: "cancelled"').slice(1)
		expect(cancels.length).toBeGreaterThan(0)
		for (const cancel of cancels) {
			expect(cancel.slice(0, 600)).toContain('ne(paymentIntents.provider, "external")')
		}
	})
})

describe("TokensController external purchase roles", () => {
	const source = readFileSync(join(__dirname, "tokens.controller.ts"), "utf8")

	it("allows super_admin and accounting to review bank transfers", () => {
		for (const method of [
			"adminListExternalPurchases",
			"adminConfirmExternalPurchase",
			"adminRejectExternalPurchase",
		]) {
			expect(source).toMatch(
				new RegExp(`@Roles\\("super_admin", "accounting"\\)[\\s\\S]{0,180}async ${method}\\(`)
			)
		}
	})
})
