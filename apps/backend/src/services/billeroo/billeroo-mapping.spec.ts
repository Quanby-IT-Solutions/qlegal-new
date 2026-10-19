import {
	allocateBillerooCompanyCode,
	allocateBillerooFirmCompanyCode,
	billerooCompanyCodeCandidates,
	billerooContactFromPhoneE164,
	billerooEnpCodeSeed,
	billerooEnpDisplayName,
	billerooFirmCodeSeed,
	billerooMerchantReferenceFromIntentId,
	intentUsesBillerooGenerateCredit,
	isAllocatedEnpBillerooCompanyCode,
	isAllocatedFirmBillerooCompanyCode,
	normalizeBillerooPhoneE164,
	pickBillerooCompanyCode,
	shouldUseFirmBillerooCompany,
	splitBillerooDisplayName,
} from "./billeroo-mapping"

describe("billeroo-mapping", () => {
	it("allocates a stable 3-char company code from user id", () => {
		const a = allocateBillerooCompanyCode("a1b2c3d4-e5f6-7890-abcd-ef1234567890")
		const b = allocateBillerooCompanyCode("a1b2c3d4-e5f6-7890-abcd-ef1234567890")
		expect(a).toBe(b)
		expect(a).toMatch(/^[0-9A-Z]{3}$/)
		expect(a).not.toBe("ABC")
		expect(isAllocatedEnpBillerooCompanyCode(a)).toBe(true)
	})

	it("allocates different codes for different ENPs", () => {
		expect(allocateBillerooCompanyCode("user-a")).not.toBe(allocateBillerooCompanyCode("user-b"))
	})

	it("allocates a stable 3-char firm company code distinct from ENP seed", () => {
		const firmId = "f1111111-2222-3333-4444-555555555555"
		const a = allocateBillerooFirmCompanyCode(firmId)
		const b = allocateBillerooFirmCompanyCode(firmId)
		expect(a).toBe(b)
		expect(a).toMatch(/^[0-9A-Z]{3}$/)
		expect(a).not.toBe(allocateBillerooCompanyCode(firmId))
		expect(isAllocatedFirmBillerooCompanyCode(a)).toBe(true)
	})

	describe("pickBillerooCompanyCode", () => {
		const seed = billerooEnpCodeSeed("user-a")
		const [first, second] = [...billerooCompanyCodeCandidates(seed)]
		const takenBy = (codes: string[]) => async (code: string) => codes.includes(code)

		it("keeps a valid stored code that nobody else holds", async () => {
			await expect(
				pickBillerooCompanyCode({ seed, current: "Z9Z", isTaken: takenBy([]) })
			).resolves.toBe("Z9Z")
		})

		it("uses the preferred candidate when nothing is stored", async () => {
			await expect(
				pickBillerooCompanyCode({ seed, current: null, isTaken: takenBy([]) })
			).resolves.toBe(first)
		})

		it("moves off a stored code another ENP or firm holds", async () => {
			await expect(
				pickBillerooCompanyCode({ seed, current: first, isTaken: takenBy([first!]) })
			).resolves.toBe(second)
		})

		it("skips taken candidates and replaces invalid stored codes", async () => {
			await expect(
				pickBillerooCompanyCode({ seed, current: "ABC", isTaken: takenBy([first!]) })
			).resolves.toBe(second)
		})

		it("uses different seeds for ENPs and firms", () => {
			expect(billerooEnpCodeSeed("x")).not.toBe(billerooFirmCodeSeed("x"))
		})
	})

	it("rejects ABC and long codes as allocated", () => {
		expect(isAllocatedEnpBillerooCompanyCode("ABC")).toBe(false)
		expect(isAllocatedEnpBillerooCompanyCode("EVN1TG3ZXNC91")).toBe(false)
		expect(isAllocatedFirmBillerooCompanyCode("ABC")).toBe(false)
		expect(isAllocatedFirmBillerooCompanyCode("FABC")).toBe(false)
	})

	it("uses firm Billeroo company only in firm workspace with membership", () => {
		expect(
			shouldUseFirmBillerooCompany({
				activeContext: "firm",
				activeSubOrgId: "firm-1",
				enpFirmSubOrgId: "firm-1",
				enpSubOrgId: "personal-1",
			})
		).toBe(true)

		expect(
			shouldUseFirmBillerooCompany({
				activeContext: "personal",
				activeSubOrgId: "firm-1",
				enpFirmSubOrgId: "firm-1",
				enpSubOrgId: "personal-1",
			})
		).toBe(false)
	})

	it("converts +63 E.164 to 09… contact", () => {
		expect(billerooContactFromPhoneE164("+639171234567")).toBe("09171234567")
	})

	it("normalizes free-form PH phones to E.164", () => {
		expect(normalizeBillerooPhoneE164("+639171234567")).toBe("+639171234567")
		expect(normalizeBillerooPhoneE164("09171234567")).toBe("+639171234567")
		expect(normalizeBillerooPhoneE164("9171234567")).toBe("+639171234567")
		expect(normalizeBillerooPhoneE164("123")).toBeNull()
	})

	it("splits display names for Billeroo contact fields", () => {
		expect(splitBillerooDisplayName("Clarence Vega")).toEqual({
			firstName: "Clarence",
			lastName: "Vega",
		})
		expect(splitBillerooDisplayName("Admin")).toEqual({
			firstName: "Admin",
			lastName: "User",
		})
	})

	it("builds display name", () => {
		expect(billerooEnpDisplayName("Juan", "Dela Cruz")).toBe("Juan Dela Cruz")
	})

	it("builds alphanumeric merchant reference from payment intent id", () => {
		const id = "a140db89-9272-4081-91eb-c13a3f06f46f"
		expect(billerooMerchantReferenceFromIntentId(id)).toBe(
			"QLA140DB899272408191EBC13A3F06F46F"
		)
	})

	it("detects Billeroo generate-credit intents", () => {
		expect(intentUsesBillerooGenerateCredit({ billerooInvoiceReference: "INV-1" })).toBe(true)
		expect(intentUsesBillerooGenerateCredit({ metadata: {} })).toBe(false)
	})
})
