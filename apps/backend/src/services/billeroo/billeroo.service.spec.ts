import { allocateBillerooFirmCompanyCode } from "./billeroo-mapping"
import { BillerooService } from "./billeroo.service"

let subOrgRows: { kind: string; name?: string; code?: string | null }[] = []
let configured = true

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
		service = new BillerooService()
		jest.spyOn(service as never, "loadBuyerProfile").mockResolvedValue(buyer as never)
		ensureGlobalEnp = jest
			.spyOn(service as never, "ensureGlobalEnpCompanyCode")
			.mockResolvedValue({ companyCode: "E1X", needsAllocate: true, syncedAt: null } as never)
		ensureFirm = jest.spyOn(service as never, "ensureFirmCompany").mockResolvedValue({
			...contact,
			companyCode: allocateBillerooFirmCompanyCode(FIRM_ID),
			companyName: "Cruz Law",
		} as never)
		ensureEnp = jest.spyOn(service as never, "ensureEnpCompany").mockResolvedValue({
			...contact,
			companyCode: "E1X",
			companyName: "Ana Cruz",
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
})
