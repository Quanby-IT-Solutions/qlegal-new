import { EsnappedApiError } from "@/services/esnapped/esnapped-errors"
import { db } from "@/common/database/database.client"

import { QuoteEinvoiceService, statusPollBackoffMs } from "./quote-einvoice.service"

jest.mock("@/config/env.config", () => ({ env: { ESNAPPED_ENABLED: "true" } }))
jest.mock("@/common/database/database.client", () => ({ db: {} }))

const CREDS = { accountId: "acct-1", username: "enp@example.com", password: "pw", hmacSecret: "s" }

function makeIntent(
	metadata: Record<string, unknown> = {},
	overrides: Record<string, unknown> = {}
) {
	return {
		id: "intent-1",
		provider: "esnapped",
		purpose: "meeting_session",
		status: "processing",
		amount: 1500,
		externalId: "inv-1",
		metadata: { esnappedInvoiceId: "inv-1", esnappedAccountId: "acct-1", ...metadata },
		...overrides,
	} as never
}

describe("QuoteEinvoiceService duplicate / already-sent recovery", () => {
	const conflict = new EsnappedApiError("conflict", 409, "CONFLICT", null)
	const esnapped = {
		createInvoice: jest.fn(),
		findInvoiceByMerchantReference: jest.fn(),
		sendInvoice: jest.fn(),
		getInvoiceStatus: jest.fn(),
	}
	type Internals = {
		createOrAdoptInvoice(creds: unknown, req: unknown, key: string): Promise<unknown>
		sendOrConfirmSent(
			creds: unknown,
			id: string
		): Promise<{ status: string; paymentUrl: string | null }>
	}
	let service: Internals

	beforeEach(() => {
		jest.clearAllMocks()
		service = new QuoteEinvoiceService(
			esnapped as never,
			{} as never,
			{} as never
		) as unknown as Internals
	})

	it("adopts the existing invoice when create returns 409 for our merchantReference", async () => {
		const existing = { id: "inv-1", referenceNo: "INV-000001" }
		esnapped.createInvoice.mockRejectedValue(conflict)
		esnapped.findInvoiceByMerchantReference.mockResolvedValue(existing)

		await expect(
			service.createOrAdoptInvoice(CREDS, { merchantReference: "A1B-0123" }, "k")
		).resolves.toBe(existing)
		expect(esnapped.findInvoiceByMerchantReference).toHaveBeenCalledWith(CREDS, "A1B-0123")
	})

	it("adopts the existing invoice on the 422 duplicate-reference error the API actually returns", async () => {
		const existing = { id: "inv-1", referenceNo: "INV-000001" }
		esnapped.createInvoice.mockRejectedValue(
			new EsnappedApiError(
				"e-Snapped POST /api/v1/invoices failed (422): UNPROCESSABLE_ENTITY | Invoice Error: Active invoice with this merchant reference already exists",
				422,
				"UNPROCESSABLE_ENTITY",
				null
			)
		)
		esnapped.findInvoiceByMerchantReference.mockResolvedValue(existing)

		await expect(
			service.createOrAdoptInvoice(CREDS, { merchantReference: "A1B-0123" }, "k")
		).resolves.toBe(existing)
	})

	it("does not treat other 422 validation errors as duplicates", async () => {
		const validation = new EsnappedApiError(
			"e-Snapped POST /api/v1/invoices failed (422): UNPROCESSABLE_ENTITY | Validation Error: Validation failed",
			422,
			"UNPROCESSABLE_ENTITY",
			null
		)
		esnapped.createInvoice.mockRejectedValue(validation)

		await expect(
			service.createOrAdoptInvoice(CREDS, { merchantReference: "A1B-0123" }, "k")
		).rejects.toBe(validation)
		expect(esnapped.findInvoiceByMerchantReference).not.toHaveBeenCalled()
	})

	it("returns the status and pay link e-Snapped reports after sending", async () => {
		const paymentUrl =
			"https://test-app.e-snapped.com/nosession/pay-invoice?requestToken=t&invoiceUuid=inv-1"
		esnapped.sendInvoice.mockResolvedValue({ id: "inv-1", status: "EMAIL_SENT", paymentUrl })

		await expect(service.sendOrConfirmSent(CREDS, "inv-1")).resolves.toEqual({
			status: "EMAIL_SENT",
			paymentUrl,
		})
	})

	it("drops a pay link that is not an https e-snapped.com URL", async () => {
		esnapped.sendInvoice.mockResolvedValue({
			id: "inv-1",
			status: "EMAIL_SENT",
			paymentUrl: "https://e-snapped.com.evil.example/pay",
		})

		await expect(service.sendOrConfirmSent(CREDS, "inv-1")).resolves.toEqual({
			status: "EMAIL_SENT",
			paymentUrl: null,
		})
	})

	it("rethrows the 409 when no invoice carries our merchantReference", async () => {
		esnapped.createInvoice.mockRejectedValue(conflict)
		esnapped.findInvoiceByMerchantReference.mockResolvedValue(null)

		await expect(
			service.createOrAdoptInvoice(CREDS, { merchantReference: "A1B-0123" }, "k")
		).rejects.toBe(conflict)
	})

	it("does not look up invoices for non-409 create errors", async () => {
		const serverError = new EsnappedApiError("boom", 500, "INTERNAL_ERROR", null)
		esnapped.createInvoice.mockRejectedValue(serverError)

		await expect(
			service.createOrAdoptInvoice(CREDS, { merchantReference: "A1B-0123" }, "k")
		).rejects.toBe(serverError)
		expect(esnapped.findInvoiceByMerchantReference).not.toHaveBeenCalled()
	})

	it("treats a 409 on send as success when the invoice is paid or cancelled", async () => {
		esnapped.sendInvoice.mockRejectedValue(conflict)
		esnapped.getInvoiceStatus.mockResolvedValue({ status: "PAID" })

		await expect(service.sendOrConfirmSent(CREDS, "inv-1")).resolves.toEqual({
			status: "PAID",
			paymentUrl: null,
		})

		esnapped.getInvoiceStatus.mockResolvedValue({ status: "CANCELLED" })
		await expect(service.sendOrConfirmSent(CREDS, "inv-1")).resolves.toEqual({
			status: "CANCELLED",
			paymentUrl: null,
		})
	})

	it("rethrows a 409 on send when the invoice is still sendable", async () => {
		esnapped.sendInvoice.mockRejectedValue(conflict)
		esnapped.getInvoiceStatus.mockResolvedValue({ status: "EMAIL_SENT" })

		await expect(service.sendOrConfirmSent(CREDS, "inv-1")).rejects.toBe(conflict)
	})
})

describe("QuoteEinvoiceService.pollIntent", () => {
	const esnapped = {
		isConfigured: jest.fn(() => true),
		getInvoiceStatus: jest.fn(),
	}
	const accounts = {
		connectedCredentialsFor: jest.fn(async (id: string) => (id === "acct-1" ? CREDS : null)),
		noteRequestFailure: jest.fn(),
	}
	let service: QuoteEinvoiceService
	let patchIntent: jest.SpyInstance

	beforeEach(() => {
		jest.clearAllMocks()
		esnapped.isConfigured.mockReturnValue(true)
		accounts.connectedCredentialsFor.mockImplementation(async (id: string) =>
			id === "acct-1" ? CREDS : null
		)
		service = new QuoteEinvoiceService(esnapped as never, {} as never, accounts as never)
		patchIntent = jest.spyOn(service as never, "patchIntent").mockImplementation((async (
			id: string,
			patch: { metadata: unknown }
		) => ({
			id,
			metadata: patch.metadata,
		})) as never)
	})

	it("returns null for non-e-Snapped intents or when e-Snapped is not configured", async () => {
		await expect(service.pollIntent(makeIntent({}, { provider: "tlpe" }))).resolves.toBeNull()
		esnapped.isConfigured.mockReturnValueOnce(false)
		await expect(service.pollIntent(makeIntent())).resolves.toBeNull()
		expect(esnapped.getInvoiceStatus).not.toHaveBeenCalled()
	})

	it("returns null when the invoice has not been created yet", async () => {
		const intent = makeIntent({ esnappedInvoiceId: undefined }, { externalId: "intent-1" })

		await expect(service.pollIntent(intent)).resolves.toBeNull()
		expect(esnapped.getInvoiceStatus).not.toHaveBeenCalled()
	})

	it("stores the remote status and reports PAID as paid", async () => {
		esnapped.getInvoiceStatus.mockResolvedValue({ status: "PAID", paymentDate: "2026-09-05" })

		const result = await service.pollIntent(makeIntent())

		expect(esnapped.getInvoiceStatus).toHaveBeenCalledWith(CREDS, "inv-1")
		expect(result).toMatchObject({ status: "PAID", paid: true })
		expect(patchIntent).toHaveBeenCalledWith(
			"intent-1",
			expect.objectContaining({
				metadata: expect.objectContaining({
					esnappedStatus: "PAID",
					esnappedPaymentDate: "2026-09-05",
				}),
			})
		)
	})

	it("reports unpaid statuses as not paid", async () => {
		esnapped.getInvoiceStatus.mockResolvedValue({ status: "SENT" })

		await expect(service.pollIntent(makeIntent())).resolves.toMatchObject({
			status: "SENT",
			paid: false,
		})
	})

	it("uses the cached status inside the throttle window unless forced", async () => {
		const intent = makeIntent({ lastPolledAt: new Date().toISOString(), esnappedStatus: "PAID" })

		await expect(service.pollIntent(intent)).resolves.toMatchObject({ status: "PAID", paid: true })
		expect(esnapped.getInvoiceStatus).not.toHaveBeenCalled()

		esnapped.getInvoiceStatus.mockResolvedValue({ status: "PAID" })
		await service.pollIntent(intent, { force: true })
		expect(esnapped.getInvoiceStatus).toHaveBeenCalledTimes(1)
	})

	it("polls again once the throttle window has passed", async () => {
		esnapped.getInvoiceStatus.mockResolvedValue({ status: "SENT" })
		const intent = makeIntent({ lastPolledAt: new Date(Date.now() - 60_000).toISOString() })

		await service.pollIntent(intent)

		expect(esnapped.getInvoiceStatus).toHaveBeenCalledTimes(1)
	})

	it("shares one in-flight request between concurrent callers", async () => {
		let resolve!: (v: unknown) => void
		esnapped.getInvoiceStatus.mockReturnValue(new Promise(r => (resolve = r)))

		const a = service.pollIntent(makeIntent())
		const b = service.pollIntent(makeIntent())
		resolve({ status: "PAID" })

		await expect(Promise.all([a, b])).resolves.toEqual([
			expect.objectContaining({ paid: true }),
			expect.objectContaining({ paid: true }),
		])
		expect(esnapped.getInvoiceStatus).toHaveBeenCalledTimes(1)
	})

	it("clears the manual-void flag once a superseded invoice is cancelled on e-Snapped", async () => {
		esnapped.getInvoiceStatus.mockResolvedValue({ status: "CANCELLED" })

		await service.pollIntent(makeIntent({ needsManualVoid: true }, { status: "cancelled" }))

		expect(patchIntent).toHaveBeenCalledWith(
			"intent-1",
			expect.objectContaining({
				metadata: expect.objectContaining({ needsManualVoid: false, esnappedStatus: "CANCELLED" }),
			})
		)
	})

	it("backs off after a transient status failure and ignores force until then", async () => {
		const failure = new EsnappedApiError("timeout", 0, null, null)
		esnapped.getInvoiceStatus.mockRejectedValue(failure)
		const started = Date.now()

		await expect(service.pollIntent(makeIntent())).resolves.toBeNull()

		const metadata = patchIntent.mock.calls[0]?.[1].metadata as {
			statusPollFailures: number
			nextStatusPollAt: string
			lastError: string
			lastPolledAt: string
		}
		expect(metadata.statusPollFailures).toBe(1)
		expect(metadata.lastError).toBe("timeout")
		expect(Date.parse(metadata.lastPolledAt)).toBeGreaterThanOrEqual(started)
		const wait = Date.parse(metadata.nextStatusPollAt) - started
		expect(wait).toBeGreaterThanOrEqual(statusPollBackoffMs(1) - 50)
		expect(wait).toBeLessThanOrEqual(statusPollBackoffMs(1) + 1_000)
		expect(accounts.noteRequestFailure).toHaveBeenCalledWith("acct-1", failure)

		jest.clearAllMocks()
		const waiting = makeIntent({
			nextStatusPollAt: new Date(Date.now() + 60_000).toISOString(),
			esnappedStatus: "EMAIL_SENT",
		})
		await expect(service.pollIntent(waiting, { force: true })).resolves.toMatchObject({
			status: "EMAIL_SENT",
			paid: false,
		})
		expect(esnapped.getInvoiceStatus).not.toHaveBeenCalled()
	})

	it("doubles the backoff and caps it at 30 minutes", async () => {
		esnapped.getInvoiceStatus.mockRejectedValue(new EsnappedApiError("unavailable", 503, null, null))
		const started = Date.now()

		await service.pollIntent(makeIntent({ statusPollFailures: 1 }))
		const second = patchIntent.mock.calls[0]?.[1].metadata as {
			statusPollFailures: number
			nextStatusPollAt: string
		}
		expect(second.statusPollFailures).toBe(2)
		const doubled = Date.parse(second.nextStatusPollAt) - started
		expect(doubled).toBeGreaterThanOrEqual(statusPollBackoffMs(2) - 50)
		expect(doubled).toBeLessThanOrEqual(statusPollBackoffMs(2) + 1_000)

		jest.clearAllMocks()
		const cappedAt = Date.now()
		await service.pollIntent(makeIntent({ statusPollFailures: 10 }))
		const capped = patchIntent.mock.calls[0]?.[1].metadata as { nextStatusPollAt: string }
		const cappedWait = Date.parse(capped.nextStatusPollAt) - cappedAt
		expect(cappedWait).toBeGreaterThanOrEqual(statusPollBackoffMs(11) - 50)
		expect(cappedWait).toBeLessThanOrEqual(statusPollBackoffMs(11) + 1_000)
		expect(statusPollBackoffMs(11)).toBe(30 * 60_000)
	})

	it("stops polling an invoice id after a 404", async () => {
		const failure = new EsnappedApiError(
			"e-Snapped GET /api/v1/invoices/inv-1/status failed (404)",
			404,
			"NOT_FOUND",
			null
		)
		esnapped.getInvoiceStatus.mockRejectedValue(failure)

		await expect(service.pollIntent(makeIntent())).resolves.toBeNull()
		expect(patchIntent).toHaveBeenCalledWith(
			"intent-1",
			expect.objectContaining({
				metadata: expect.objectContaining({
					statusPollBlocked: true,
					lastError: failure.message,
				}),
			})
		)

		jest.clearAllMocks()
		await expect(
			service.pollIntent(makeIntent({ statusPollBlocked: true }), { force: true })
		).resolves.toMatchObject({ paid: false })
		expect(esnapped.getInvoiceStatus).not.toHaveBeenCalled()
	})

	it("does not call status again after the issuing account is rejected", async () => {
		const failure = new EsnappedApiError(
			"e-Snapped GET /api/v1/invoices/inv-1/status failed (401)",
			401,
			"INVALID_TOKEN",
			null
		)
		esnapped.getInvoiceStatus.mockRejectedValue(failure)

		await expect(service.pollIntent(makeIntent())).resolves.toBeNull()
		expect(accounts.noteRequestFailure).toHaveBeenCalledWith("acct-1", failure)
		expect(patchIntent).toHaveBeenCalledWith(
			"intent-1",
			expect.objectContaining({
				metadata: expect.objectContaining({ accountUnavailable: true, lastError: failure.message }),
			})
		)
		expect(patchIntent.mock.calls[0]?.[1].metadata.statusPollBlocked).toBeUndefined()

		const statusCalls = esnapped.getInvoiceStatus.mock.calls.length
		const patches = patchIntent.mock.calls.length
		accounts.connectedCredentialsFor.mockResolvedValue(null)
		await expect(service.pollIntent(makeIntent({ accountUnavailable: true }))).resolves.toBeNull()
		expect(esnapped.getInvoiceStatus).toHaveBeenCalledTimes(statusCalls)
		expect(patchIntent).toHaveBeenCalledTimes(patches)
	})

	it("flags the intent for follow-up when its issuing account is gone", async () => {
		await expect(
			service.pollIntent(makeIntent({ esnappedAccountId: "acct-deleted" }))
		).resolves.toBeNull()
		expect(esnapped.getInvoiceStatus).not.toHaveBeenCalled()
		expect(patchIntent).toHaveBeenCalledWith("intent-1", {
			metadata: { accountUnavailable: true, lastPolledAt: expect.any(String) },
		})
	})
})

describe("QuoteEinvoiceService.assertCanInvoiceQuote", () => {
	const esnapped = { isEnabled: jest.fn(() => true) }
	const billeroo = { ensureCompanyForQuote: jest.fn() }
	const accounts = { isReadyForQuote: jest.fn() }
	let service: QuoteEinvoiceService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new QuoteEinvoiceService(esnapped as never, billeroo as never, accounts as never)
	})

	it("blocks paid quotes until the ENP connects an e-Snapped account", async () => {
		accounts.isReadyForQuote.mockResolvedValue(false)

		await expect(service.assertCanInvoiceQuote("enp-1", null)).rejects.toMatchObject({
			code: "BAD_REQUEST",
			data: { reason: "esnapped_not_connected" },
		})
		expect(billeroo.ensureCompanyForQuote).not.toHaveBeenCalled()
	})

	it("passes once the account is connected and the Billeroo company exists", async () => {
		accounts.isReadyForQuote.mockResolvedValue(true)
		billeroo.ensureCompanyForQuote.mockResolvedValue({ companyCode: "A1Z" })

		await expect(service.assertCanInvoiceQuote("enp-1", "firm-1")).resolves.toBeUndefined()
		expect(billeroo.ensureCompanyForQuote).toHaveBeenCalledWith("enp-1", "firm-1")
	})

	it("is a no-op when e-Snapped is disabled", async () => {
		esnapped.isEnabled.mockReturnValueOnce(false)

		await expect(service.assertCanInvoiceQuote("enp-1", null)).resolves.toBeUndefined()
		expect(accounts.isReadyForQuote).not.toHaveBeenCalled()
	})
})

describe("QuoteEinvoiceService.issueForAppointment wallet credit", () => {
	const esnapped = { isEnabled: jest.fn(() => true) }
	const walletCredit = {
		reserveForQuote: jest.fn(),
		releaseQuoteCredit: jest.fn(),
		confirmQuoteCoveredByCredit: jest.fn(),
	}
	const mockDb = db as unknown as { select: jest.Mock; insert: jest.Mock }
	let insertedValues: Record<string, unknown> | null
	let service: QuoteEinvoiceService
	let supersedeOpen: jest.SpyInstance
	let attemptIssue: jest.SpyInstance

	function givenAppointment(apt: Record<string, unknown>) {
		mockDb.select = jest.fn(() => ({
			from: () => ({ where: () => ({ limit: async () => [apt] }) }),
		}))
	}

	function givenPricing(totalPhp: number) {
		jest.spyOn(service as never, "appointmentPricing").mockResolvedValue({
			totalPhp,
			breakdown: { totalPhp },
			outstandingCancellationFeesPhp: 0,
		} as never)
	}

	beforeEach(() => {
		jest.clearAllMocks()
		insertedValues = null
		mockDb.insert = jest.fn(() => ({
			values: (v: Record<string, unknown>) => {
				insertedValues = v
				return { returning: async () => [{ id: "intent-new", ...v }] }
			},
		}))
		service = new QuoteEinvoiceService(esnapped as never, {} as never, {} as never)
		service.registerWalletCredit(walletCredit)
		supersedeOpen = jest.spyOn(service, "supersedeOpen").mockResolvedValue(0)
		jest.spyOn(service as never, "findReusableOpenIntent").mockResolvedValue(null as never)
		attemptIssue = jest
			.spyOn(service as never, "attemptIssue")
			.mockImplementation((async (id: string) => ({ id })) as never)
	})

	const quoteSent = {
		id: "apt-1",
		status: "quote_sent",
		bookingPaymentMethod: "online",
		clientUserId: "client-1",
		workspaceSubOrgId: "ws-1",
		title: "Affidavit",
	}

	it("invoices only the amount left after auto-applied credit", async () => {
		givenAppointment(quoteSent)
		givenPricing(1500)
		walletCredit.reserveForQuote.mockResolvedValue(400)

		await service.issueForAppointment("apt-1")

		expect(walletCredit.reserveForQuote).toHaveBeenCalledWith({
			appointmentId: "apt-1",
			clientUserId: "client-1",
			workspaceSubOrgId: "ws-1",
			quoteTotalPhp: 1500,
		})
		expect(insertedValues).toMatchObject({
			amount: 1100,
			metadata: expect.objectContaining({ walletAppliedPhp: 400 }),
		})
		expect(supersedeOpen).toHaveBeenCalledWith(
			{ appointmentId: "apt-1" },
			"Quote was revised",
			null,
			{
				keepWalletCredit: true,
			}
		)
		expect(attemptIssue).toHaveBeenCalledWith("intent-new")
	})

	it("confirms the quote without an invoice when credit covers the full total", async () => {
		givenAppointment(quoteSent)
		givenPricing(1500)
		walletCredit.reserveForQuote.mockResolvedValue(1500)

		await expect(service.issueForAppointment("apt-1")).resolves.toBeNull()

		expect(mockDb.insert).not.toHaveBeenCalled()
		expect(supersedeOpen).toHaveBeenCalledWith(
			{ appointmentId: "apt-1" },
			"Quote is fully covered by wallet credit",
			null,
			{ keepWalletCredit: true }
		)
		expect(walletCredit.confirmQuoteCoveredByCredit).toHaveBeenCalledWith("apt-1")
	})

	it("does not reserve credit for cash bookings", async () => {
		givenAppointment({ ...quoteSent, bookingPaymentMethod: "cash" })
		givenPricing(1500)

		await expect(service.issueForAppointment("apt-1")).resolves.toBeNull()
		expect(walletCredit.reserveForQuote).not.toHaveBeenCalled()
		expect(mockDb.insert).not.toHaveBeenCalled()
	})

	it("releases held credit (no keep flag) when the quote drops to ₱0", async () => {
		givenAppointment(quoteSent)
		givenPricing(0)

		await expect(service.issueForAppointment("apt-1")).resolves.toBeNull()
		expect(walletCredit.reserveForQuote).not.toHaveBeenCalled()
		expect(supersedeOpen).toHaveBeenCalledWith({ appointmentId: "apt-1" }, "Quote total is now ₱0")
	})
})

describe("QuoteEinvoiceService.supersedeOpen wallet credit", () => {
	const walletCredit = {
		reserveForQuote: jest.fn(),
		releaseQuoteCredit: jest.fn(),
		confirmQuoteCoveredByCredit: jest.fn(),
	}
	const mockDb = db as unknown as { select: jest.Mock }
	let service: QuoteEinvoiceService

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.select = jest.fn(() => ({ from: () => ({ where: async () => [] }) }))
		service = new QuoteEinvoiceService({} as never, {} as never, {} as never)
		service.registerWalletCredit(walletCredit)
	})

	it("returns appointment credit unless the caller keeps it for a replacement invoice", async () => {
		await service.supersedeOpen({ appointmentId: "apt-1" }, "Quote was cancelled")
		expect(walletCredit.releaseQuoteCredit).toHaveBeenCalledWith("apt-1")

		walletCredit.releaseQuoteCredit.mockClear()
		await service.supersedeOpen({ appointmentId: "apt-1" }, "Quote was revised", null, {
			keepWalletCredit: true,
		})
		expect(walletCredit.releaseQuoteCredit).not.toHaveBeenCalled()
	})

	it("never touches wallet credit for CTC invoices", async () => {
		await service.supersedeOpen({ enbAccessRequestId: "ctc-1" }, "CTC quote revised")
		expect(walletCredit.releaseQuoteCredit).not.toHaveBeenCalled()
	})
})
