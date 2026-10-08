import { readFileSync } from "node:fs"
import { join } from "node:path"
import { ORPCError } from "@orpc/server"

import { BillerooHttpError } from "@/services/billeroo/billeroo.client"

import { SESSION_QREDIT_REDEEM_FAILED_MESSAGE, TokensService } from "./tokens.service"

const inquire = jest.fn()
const redeem = jest.fn()

jest.mock("@/config/env.config", () => ({ env: {} }))
let ledgerRows: { id: string; metadata: Record<string, unknown> }[] = []
const ledgerUpdates: Record<string, unknown>[] = []

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: () => ({ from: () => ({ where: async () => ledgerRows }) }),
		update: () => ({
			set: (values: Record<string, unknown>) => {
				ledgerUpdates.push(values)
				return { where: async () => undefined }
			},
		}),
	},
}))

jest.mock("@/services/billeroo/billeroo-vouchers", () => ({
	BILLEROO_REDEEM_OK_STATUS: "OK.00.00",
	billerooInquireRedeem: (...a: unknown[]) => inquire(...a),
	billerooRedeemVouchers: (...a: unknown[]) => redeem(...a),
	billerooRedeemReference: (id: string, type: string) => `QL-${id}-${type}`,
}))

type RedeemFn = (input: {
	appointmentId: string
	enpUserId: string
	workspaceSubOrgId: string
	voucherCount: number
}) => Promise<unknown>

function makeService(configured = true) {
	const billeroo = {
		isConfigured: () => configured,
		ensureCompanyForQuote: jest.fn(async () => ({ companyCode: "AP2" })),
	}
	const svc = new TokensService({} as never, billeroo as never, {} as never, {} as never)
	;(svc as unknown as { waitBeforeBillerooRetry: () => Promise<void> }).waitBeforeBillerooRetry =
		async () => undefined
	const redeemFn = (
		svc as unknown as { redeemSessionQreditsOnBilleroo: RedeemFn }
	).redeemSessionQreditsOnBilleroo.bind(svc)
	return { redeemFn, billeroo }
}

const INPUT = {
	appointmentId: "apt-1",
	enpUserId: "enp-1",
	workspaceSubOrgId: "ws-1",
	voucherCount: 3,
}

const OK_RESULT = {
	ok: true,
	statusCode: "OK.00.00",
	statusDescription: null,
	voucherReferences: ["V1"],
	voucherAmount: 80,
}

beforeEach(() => {
	inquire.mockReset()
	redeem.mockReset()
})

describe("TokensService session Qredit redeem", () => {
	it("skips when Billeroo is not configured or nothing is owed", async () => {
		await expect(makeService(false).redeemFn(INPUT)).resolves.toBeNull()
		await expect(makeService().redeemFn({ ...INPUT, voucherCount: 0 })).resolves.toBeNull()
		expect(redeem).not.toHaveBeenCalled()
	})

	it("redeems on the wallet owner's company with a deterministic reference", async () => {
		inquire.mockResolvedValue(null)
		redeem.mockResolvedValue({
			ok: true,
			statusCode: "OK.00.00",
			statusDescription: null,
			voucherReferences: ["V1"],
			voucherAmount: 80,
		})
		const { redeemFn, billeroo } = makeService()
		await expect(redeemFn(INPUT)).resolves.toEqual({
			transactionReference: "QL-apt-1-session_qredits",
			companyCode: "AP2",
			voucherCount: 3,
			voucherReferences: ["V1"],
			voucherAmount: 80,
		})
		expect(billeroo.ensureCompanyForQuote).toHaveBeenCalledWith("enp-1", "ws-1")
		expect(redeem).toHaveBeenCalledWith({
			transactionReference: "QL-apt-1-session_qredits",
			companyCode: "AP2",
			voucherCount: 3,
		})
	})

	it("reuses an earlier successful redeem instead of redeeming twice", async () => {
		inquire.mockResolvedValue({
			ok: true,
			statusCode: "OK.00.00",
			statusDescription: null,
			voucherReferences: ["V0"],
			voucherAmount: 60,
		})
		await expect(makeService().redeemFn(INPUT)).resolves.toMatchObject({
			voucherReferences: ["V0"],
		})
		expect(redeem).not.toHaveBeenCalled()
	})

	it("blocks with PRECONDITION_FAILED when Billeroo refuses (ER.00.00)", async () => {
		inquire.mockResolvedValue(null)
		redeem.mockResolvedValue({
			ok: false,
			statusCode: "ER.00.00",
			statusDescription: "Redeem Failed",
		})
		const err = await makeService()
			.redeemFn(INPUT)
			.catch((e: unknown) => e)
		expect(err).toBeInstanceOf(ORPCError)
		expect((err as ORPCError<string, unknown>).code).toBe("PRECONDITION_FAILED")
		expect((err as Error).message).toBe(SESSION_QREDIT_REDEEM_FAILED_MESSAGE)
	})

	it("blocks with BAD_GATEWAY when Billeroo stays unreachable after retries", async () => {
		inquire.mockResolvedValue(null)
		redeem.mockRejectedValue(new Error("timeout"))
		const err = await makeService()
			.redeemFn(INPUT)
			.catch((e: unknown) => e)
		expect((err as ORPCError<string, unknown>).code).toBe("BAD_GATEWAY")
		expect(redeem).toHaveBeenCalledTimes(3)
		expect(inquire).toHaveBeenCalledTimes(3)
	})

	it("retries a transient network failure, inquiring before each attempt", async () => {
		inquire.mockResolvedValue(null)
		redeem.mockRejectedValueOnce(new TypeError("fetch failed")).mockResolvedValueOnce(OK_RESULT)
		await expect(makeService().redeemFn(INPUT)).resolves.toMatchObject({
			voucherReferences: ["V1"],
		})
		expect(redeem).toHaveBeenCalledTimes(2)
		expect(inquire).toHaveBeenCalledTimes(2)
	})

	it("does not redeem again when the failed attempt actually went through", async () => {
		inquire.mockResolvedValueOnce(null).mockResolvedValueOnce(OK_RESULT)
		redeem.mockRejectedValueOnce(new Error("Billeroo request timed out after 15000ms"))
		await expect(makeService().redeemFn(INPUT)).resolves.toMatchObject({
			voucherReferences: ["V1"],
		})
		expect(redeem).toHaveBeenCalledTimes(1)
	})

	it("retries Billeroo 5xx but not other HTTP errors", async () => {
		inquire.mockResolvedValue(null)
		redeem
			.mockRejectedValueOnce(new BillerooHttpError("down", 503, "Service Unavailable"))
			.mockResolvedValueOnce(OK_RESULT)
		await expect(makeService().redeemFn(INPUT)).resolves.toMatchObject({
			voucherReferences: ["V1"],
		})
		expect(redeem).toHaveBeenCalledTimes(2)

		redeem.mockReset()
		redeem.mockRejectedValue(new BillerooHttpError("bad", 401, "Unauthorized"))
		const err = await makeService()
			.redeemFn(INPUT)
			.catch((e: unknown) => e)
		expect((err as ORPCError<string, unknown>).code).toBe("BAD_GATEWAY")
		expect(redeem).toHaveBeenCalledTimes(1)
	})

	it("does not retry a refused redeem (ER.00.00)", async () => {
		inquire.mockResolvedValue(null)
		redeem.mockResolvedValue({ ok: false, statusCode: "ER.00.00", statusDescription: null })
		const err = await makeService()
			.redeemFn(INPUT)
			.catch((e: unknown) => e)
		expect((err as ORPCError<string, unknown>).code).toBe("PRECONDITION_FAILED")
		expect(redeem).toHaveBeenCalledTimes(1)
	})
})

describe("TokensService.confirmSessionRedeemFromWebhook", () => {
	const svc = new TokensService({} as never, {} as never, {} as never, {} as never)
	const payload = {
		transactionReference: "QLREF",
		companyCode: "ap2",
		statusCode: "OK.00.00",
		voucherReference: ["V1"],
		voucherAmount: "60.00",
	}

	beforeEach(() => {
		ledgerUpdates.length = 0
		ledgerRows = [
			{ id: "l1", metadata: { billerooRedeemReference: "QLREF", billerooCompanyCode: "AP2" } },
		]
	})

	it("marks matching ledger debits confirmed", async () => {
		await expect(svc.confirmSessionRedeemFromWebhook(payload)).resolves.toEqual({
			matched: true,
			confirmed: true,
		})
		expect(ledgerUpdates[0]!.metadata).toMatchObject({
			billerooRedeemReference: "QLREF",
			billerooRedeemConfirmed: true,
			billerooVoucherReferences: ["V1"],
			billerooVoucherAmount: 60,
		})
	})

	it("ignores unknown references, failed statuses and company mismatches", async () => {
		ledgerRows = []
		await expect(svc.confirmSessionRedeemFromWebhook(payload)).resolves.toMatchObject({
			matched: false,
		})
		ledgerRows = [
			{ id: "l1", metadata: { billerooRedeemReference: "QLREF", billerooCompanyCode: "AP2" } },
		]
		await expect(
			svc.confirmSessionRedeemFromWebhook({ ...payload, statusCode: "ER.00.00" })
		).resolves.toMatchObject({ matched: true, confirmed: false })
		await expect(
			svc.confirmSessionRedeemFromWebhook({ ...payload, companyCode: "ZZZ" })
		).resolves.toEqual({ matched: true, confirmed: false, companyMismatch: true })
		expect(ledgerUpdates).toHaveLength(0)
	})
})

describe("Appointment end redeems before marking ended", () => {
	const source = readFileSync(join(__dirname, "../appointments/appointments.service.ts"), "utf8")

	it("prepares (redeems) the charge before each status: ended update", () => {
		expect(source).toMatch(
			/prepareSessionCharge\(appointmentId\)[\s\S]*?status: "ended"[\s\S]*?chargeEnpTokensForCompletedSession\(appointmentId, preparedCharge\)/
		)
		expect(source).toMatch(
			/prepareSessionCharge\(id\)[\s\S]*?\.update\(appointments\)[\s\S]*?chargeEnpTokensForCompletedSession\(id, preparedCharge\)/
		)
		expect(source).toContain(
			"preparedParentCharge = await this.tokens.prepareSessionCharge(row.parentAppointmentId)"
		)
		expect(source).toContain(
			"chargeEnpTokensForCompletedSession(parentAppointmentId, preparedCharge)"
		)
	})
})
