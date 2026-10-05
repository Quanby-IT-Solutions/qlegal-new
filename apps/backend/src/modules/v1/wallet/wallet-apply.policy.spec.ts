import { db } from "@/common/database/database.client"

import { WalletService } from "./wallet.service"

jest.mock("@/config/env.config", () => ({ env: {} }))
jest.mock("@/common/database/database.client", () => ({ db: {} }))

describe("WalletService.reserveForQuote (auto-applied cancellation credit)", () => {
	const mockDb = db as unknown as { transaction: jest.Mock }
	let service: WalletService
	let applied: jest.SpyInstance
	let allocatable: jest.SpyInstance
	let restore: jest.SpyInstance
	let allocate: jest.SpyInstance

	const input = {
		appointmentId: "apt-1",
		clientUserId: "client-1",
		workspaceSubOrgId: "ws-1",
		quoteTotalPhp: 1000,
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.transaction = jest.fn(async (fn: (tx: unknown) => unknown) => fn({}))
		service = new WalletService(
			{} as never,
			{} as never,
			{} as never,
			{} as never,
			{ registerWalletCredit: jest.fn() } as never
		)
		applied = jest.spyOn(service, "walletAppliedPhpForAppointment").mockResolvedValue(0)
		allocatable = jest
			.spyOn(service as never, "sumAllocatableCreditsPhp")
			.mockResolvedValue(0 as never)
		restore = jest.spyOn(service, "restoreQuoteApplyOnCancel").mockResolvedValue(undefined as never)
		allocate = jest
			.spyOn(service as never, "allocateFromCreditsTx")
			.mockResolvedValue(undefined as never)
	})

	it("registers itself with the quote e-invoice service on init", () => {
		const quoteEinvoice = { registerWalletCredit: jest.fn() }
		const wallet = new WalletService(
			{} as never,
			{} as never,
			{} as never,
			{} as never,
			quoteEinvoice as never
		)
		wallet.onModuleInit()
		expect(quoteEinvoice.registerWalletCredit).toHaveBeenCalledWith(wallet)
	})

	it("covers the full quote when credit exceeds the total", async () => {
		allocatable.mockResolvedValue(1500 as never)

		await expect(service.reserveForQuote(input)).resolves.toBe(1000)
		expect(allocate).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({
				amountPhp: 1000,
				debitEntryType: "quote_apply",
				appointmentId: "apt-1",
				metadata: { quoteTotalPhp: 1000, autoApplied: true },
			})
		)
	})

	it("applies partial credit and leaves the rest for the e-invoice", async () => {
		allocatable.mockResolvedValue(300 as never)

		await expect(service.reserveForQuote(input)).resolves.toBe(300)
		expect(allocate).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ amountPhp: 300 })
		)
	})

	it("is idempotent when the held credit already matches", async () => {
		applied.mockResolvedValue(400)
		allocatable.mockResolvedValue(0 as never)

		await expect(service.reserveForQuote(input)).resolves.toBe(400)
		expect(restore).not.toHaveBeenCalled()
		expect(allocate).not.toHaveBeenCalled()
	})

	it("re-reserves when a revised quote is lower than the held credit", async () => {
		applied.mockResolvedValue(1000)
		allocatable.mockResolvedValue(200 as never)

		await expect(service.reserveForQuote({ ...input, quoteTotalPhp: 600 })).resolves.toBe(600)
		expect(restore).toHaveBeenCalledWith({
			userId: "client-1",
			appointmentId: "apt-1",
			cancelledBy: "system",
		})
		expect(allocate).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ amountPhp: 600 })
		)
	})

	it("applies nothing without credit", async () => {
		await expect(service.reserveForQuote(input)).resolves.toBe(0)
		expect(allocate).not.toHaveBeenCalled()
	})
})
