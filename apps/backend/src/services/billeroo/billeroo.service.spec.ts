import { allocateBillerooCompanyCode, allocateBillerooFirmCompanyCode } from "./billeroo-mapping"
import { BillerooService } from "./billeroo.service"

let subOrgRows: { kind: string; name?: string; code?: string | null }[] = []
let configured = true
/** Results for successive `tx.select(...).limit()` calls inside claimCompanyCode; empty = no row. */
let txSelectResults: unknown[][] = []
const txUpdateSets: unknown[] = []

jest.mock("@/config/env.config", () => ({ env: {} }))

jest.mock("./billeroo.client", () => ({
	billerooConfigured: () => configured,
}))

const upsertCompanies = jest.fn(async () => undefined)
jest.mock("./billeroo-company", () => ({
	billerooUpsertCompanies: (...args: unknown[]) => upsertCompanies(...(args as [])),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => ({
			from: jest.fn(() => ({
				where: jest.fn(() => ({
					limit: jest.fn(async () => subOrgRows),
				})),
			})),
		})),
		update: jest.fn(() => ({
			set: jest.fn(() => ({ where: jest.fn(async () => undefined) })),
		})),
		transaction: jest.fn(async (fn: (tx: unknown) => unknown) =>
			fn({
				execute: jest.fn(async () => undefined),
				select: jest.fn(() => ({
					from: jest.fn(() => ({
						where: jest.fn(() => ({
							limit: jest.fn(async () => txSelectResults.shift() ?? []),
						})),
					})),
				})),
				update: jest.fn(() => ({
					set: jest.fn((values: unknown) => {
						txUpdateSets.push(values)
						return { where: jest.fn(async () => undefined) }
					}),
				})),
			})
		),
	},
}))

const FIRM_ID = "11111111-1111-4111-8111-111111111111"
const SOLO_ID = "22222222-2222-4222-8222-222222222222"

const buyer = {
	email: "enp@example.com",
	firstName: "Ana",
	lastName: "Cruz",
	phoneE164: "+639171234567",
	enpSubOrgId: SOLO_ID,
	enpFirmSubOrgId: FIRM_ID,
	globalProfileId: "global-1",
	globalBillerooCompanyCode: null,
	globalBillerooCompanySyncedAt: null,
	enpBillerooCompanyCode: null,
	enpBillerooCompanySyncedAt: null,
}

const contact = {
	email: buyer.email,
	firstName: buyer.firstName,
	lastName: buyer.lastName,
	contact: "09171234567",
	phoneE164: buyer.phoneE164,
}

describe("BillerooService.ensureCompanyForQuote", () => {
	let service: BillerooService
	let ensureFirm: jest.SpyInstance
	let ensureEnp: jest.SpyInstance
	let ensureGlobalEnp: jest.SpyInstance

	beforeEach(() => {
		configured = true
		subOrgRows = []
		upsertCompanies.mockReset()
		upsertCompanies.mockResolvedValue(undefined)
		txSelectResults = []
		txUpdateSets.length = 0
		service = new BillerooService()
		jest.spyOn(service as never, "loadBuyerProfile").mockResolvedValue(buyer as never)
		ensureGlobalEnp = jest
			.spyOn(service as never, "ensureGlobalEnpCompanyCode")
			.mockResolvedValue({ companyCode: "E1X", needsAllocate: true, syncedAt: null } as never)
		ensureFirm = jest.spyOn(service as never, "ensureFirmCompany").mockResolvedValue({
			...contact,
			companyCode: allocateBillerooFirmCompanyCode(FIRM_ID),
			companyName: "Cruz Law",
			owner: "firm",
		} as never)
		ensureEnp = jest.spyOn(service as never, "ensureEnpCompany").mockResolvedValue({
			...contact,
			companyCode: "E1X",
			companyName: "Ana Cruz",
			owner: "enp",
		} as never)
	})

	it("uses the firm company for a quote sent from the ENP's firm workspace", async () => {
		subOrgRows = [{ kind: "firm" }]

		const result = await service.ensureCompanyForQuote("enp-1", FIRM_ID)

		expect(ensureFirm).toHaveBeenCalledWith("enp-1", FIRM_ID, buyer, {
			tolerateUpsertFailure: true,
		})
		expect(ensureEnp).not.toHaveBeenCalled()
		expect(result.owner).toBe("firm")
		expect(result.firmSubOrgId).toBe(FIRM_ID)
	})

	it("uses the ENP's own company for a solo workspace quote", async () => {
		subOrgRows = [{ kind: "solo" }]

		const result = await service.ensureCompanyForQuote("enp-1", SOLO_ID)

		expect(ensureEnp).toHaveBeenCalledWith("enp-1", buyer, { tolerateUpsertFailure: true })
		expect(ensureFirm).not.toHaveBeenCalled()
		expect(result).toMatchObject({ owner: "enp", firmSubOrgId: null, companyCode: "E1X" })
	})

	it("uses the ENP's own company when no workspace is recorded", async () => {
		const result = await service.ensureCompanyForQuote("enp-1", null)

		expect(ensureEnp).toHaveBeenCalled()
		expect(result.owner).toBe("enp")
	})

	it("ignores a firm workspace the ENP does not belong to", async () => {
		subOrgRows = [{ kind: "firm" }]

		const result = await service.ensureCompanyForQuote(
			"enp-1",
			"33333333-3333-4333-8333-333333333333"
		)

		expect(ensureFirm).not.toHaveBeenCalled()
		expect(result.owner).toBe("enp")
	})

	it("does not block a quote when the Billeroo upsert fails for a newly allocated code", async () => {
		ensureEnp.mockRestore()
		upsertCompanies.mockRejectedValueOnce(
			new Error("Billeroo PUT /voucher/company failed (422): Company code does not exist")
		)

		const result = await service.ensureCompanyForQuote("enp-1", null)

		expect(upsertCompanies).toHaveBeenCalledTimes(1)
		expect(result).toMatchObject({ owner: "enp", companyName: "Ana Cruz" })
		expect(result.companyCode).toHaveLength(3)
	})

	it("allocates codes locally when Billeroo is not configured", async () => {
		configured = false
		subOrgRows = [{ kind: "firm", name: "Cruz Law", code: null }]

		const firm = await service.ensureCompanyForQuote("enp-1", FIRM_ID)
		const solo = await service.ensureCompanyForQuote("enp-1", null)

		expect(ensureFirm).not.toHaveBeenCalled()
		expect(ensureEnp).not.toHaveBeenCalled()
		expect(firm).toMatchObject({
			owner: "firm",
			companyName: "Cruz Law",
			companyCode: allocateBillerooFirmCompanyCode(FIRM_ID),
		})
		expect(solo).toMatchObject({ owner: "enp", firmSubOrgId: null, companyName: "Ana Cruz" })
		expect(solo.companyCode).toHaveLength(3)
	})

	it("resolves personal companies through the global profile merchant", async () => {
		ensureEnp.mockRestore()
		ensureGlobalEnp.mockResolvedValueOnce({
			companyCode: "G1P",
			needsAllocate: false,
			syncedAt: new Date("2026-10-01T00:00:00Z"),
		} as never)

		const result = await service.ensureCompanyForQuote("enp-1", null)

		expect(result).toMatchObject({ owner: "enp", companyCode: "G1P" })
		expect(upsertCompanies).not.toHaveBeenCalled()
	})

	it("treats a firm fallback to the ENP company as an ENP-owned quote", async () => {
		ensureFirm.mockResolvedValueOnce({
			...contact,
			companyCode: "E1X",
			companyName: "Ana Cruz",
			owner: "enp",
		} as never)
		subOrgRows = [{ kind: "firm" }]

		const result = await service.ensureCompanyForQuote("enp-1", FIRM_ID)

		expect(result).toMatchObject({ owner: "enp", firmSubOrgId: null })
	})
})

describe("BillerooService company code claiming", () => {
	const claim = (service: BillerooService, owner: unknown) =>
		(
			service as unknown as {
				claimCompanyCode: (o: unknown) => Promise<{ code: string; changed: boolean }>
			}
		).claimCompanyCode(owner)

	beforeEach(() => {
		txSelectResults = []
		txUpdateSets.length = 0
	})

	it("keeps a stored ENP code that no firm or other ENP holds", async () => {
		txSelectResults = [[{ code: "Q7K" }], [], []]

		await expect(claim(new BillerooService(), { kind: "enp", userId: "enp-1" })).resolves.toEqual({
			code: "Q7K",
			changed: false,
		})
		expect(txUpdateSets).toHaveLength(0)
	})

	it("moves an ENP off a code a firm already holds and re-syncs the firm", async () => {
		const clashing = allocateBillerooCompanyCode("enp-1")
		// stored lookup, then ENP check (free) and firm check (taken) for the stored code
		txSelectResults = [[{ code: clashing }], [], [{ id: FIRM_ID }]]

		const result = await claim(new BillerooService(), { kind: "enp", userId: "enp-1" })

		expect(result.changed).toBe(true)
		expect(result.code).toMatch(/^[0-9A-Z]{3}$/)
		expect(result.code).not.toBe(clashing)
		expect(txUpdateSets[0]).toMatchObject({
			billerooCompanyCode: result.code,
			billerooCompanySyncedAt: null,
		})
		expect(txUpdateSets.slice(1)).toEqual([
			expect.objectContaining({ billerooCompanySyncedAt: null }),
			expect.objectContaining({ billerooCompanySyncedAt: null }),
		])
	})

	it("assigns a firm a code that is not held by any ENP", async () => {
		const preferred = allocateBillerooFirmCompanyCode(FIRM_ID)
		// no stored code; preferred candidate is held by an ENP
		txSelectResults = [[{ code: null }], [{ id: "enp-9" }]]

		const result = await claim(new BillerooService(), { kind: "firm", subOrgId: FIRM_ID })

		expect(result.changed).toBe(true)
		expect(result.code).not.toBe(preferred)
		expect(txUpdateSets).toHaveLength(1)
	})
})
