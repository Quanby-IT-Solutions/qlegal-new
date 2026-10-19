import {
	applyEsnappedCreditToItems,
	buildEsnappedBilling,
	buildEsnappedCustomer,
	buildEsnappedInvoiceRequest,
	buildEsnappedNotes,
	buildEsnappedQuoteItems,
	companyCodeFromEsnappedMerchantReference,
	esnappedDueDate,
	esnappedMerchantReference,
	esnappedProductReferenceId,
	sumEsnappedItems,
} from "./esnapped-mapping"

const INTENT_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6"

describe("esnappedMerchantReference", () => {
	it("is exactly 20 chars and carries the company code", () => {
		const ref = esnappedMerchantReference("a1z", INTENT_ID)
		expect(ref).toBe("A1Z3FA85F6457174562B")
		expect(ref).toHaveLength(20)
		expect(ref).toMatch(/^[0-9A-Z]+$/)
		expect(companyCodeFromEsnappedMerchantReference(ref)).toBe("A1Z")
	})

	it("rejects invalid company codes", () => {
		expect(() => esnappedMerchantReference("ABCD", INTENT_ID)).toThrow()
		expect(() => esnappedMerchantReference("", INTENT_ID)).toThrow()
	})

	it("returns null for foreign references", () => {
		expect(companyCodeFromEsnappedMerchantReference("ORDER-2025-001")).toBeNull()
	})
})

describe("buildEsnappedQuoteItems", () => {
	it("itemizes documents plus platform fees and drops ₱0 lines", () => {
		const items = buildEsnappedQuoteItems(
			[
				{ name: "Affidavit of Loss", act: "Jurat", feePhp: 530 },
				{ name: "Waived doc", feePhp: 0 },
			],
			{ qreditsConsumed: 2, qreditsFeePhp: 100, processingFeePhp: 0, vatPhp: 76 }
		)
		expect(items).toEqual([
			{
				productName: "Notarial fee: Affidavit of Loss – Jurat",
				referenceId: esnappedProductReferenceId("Notarial fee: Affidavit of Loss – Jurat"),
				quantity: 1,
				unitPrice: 530,
			},
			{
				productName: "Qredits (2)",
				referenceId: esnappedProductReferenceId("Qredits (2)"),
				quantity: 1,
				unitPrice: 100,
			},
			{
				productName: "VAT",
				referenceId: esnappedProductReferenceId("VAT"),
				quantity: 1,
				unitPrice: 76,
			},
		])
		expect(sumEsnappedItems(items)).toBe(706)
	})

	it("gives each distinct line name its own stable product reference", () => {
		const ref = esnappedProductReferenceId("Notarial fee: Deed of Sale")
		expect(ref).toMatch(/^QL-[0-9A-F]{12}$/)
		expect(esnappedProductReferenceId(" notarial fee: deed of sale ")).toBe(ref)
		expect(esnappedProductReferenceId("Notarial fee: Affidavit")).not.toBe(ref)
	})

	it("returns no items when everything is ₱0", () => {
		expect(
			buildEsnappedQuoteItems([{ name: "Free", feePhp: 0 }], {
				qreditsConsumed: 0,
				qreditsFeePhp: 0,
				processingFeePhp: 0,
				vatPhp: 0,
			})
		).toEqual([])
	})
})

describe("buildEsnappedCustomer", () => {
	it("prefers profile names and falls back to splitting the display name", () => {
		expect(
			buildEsnappedCustomer({
				email: "a@b.co",
				firstName: "Juan",
				lastName: "Cruz",
				phoneE164: "+639171234567",
			})
		).toEqual({
			type: "B2C",
			firstName: "Juan",
			lastName: "Cruz",
			email: "a@b.co",
			mobile: "+639171234567",
		})
		expect(buildEsnappedCustomer({ email: "a@b.co", displayName: "Maria de la Cruz" })).toEqual({
			type: "B2C",
			firstName: "Maria de la",
			lastName: "Cruz",
			email: "a@b.co",
		})
	})

	it("requires an email", () => {
		expect(() => buildEsnappedCustomer({ email: " " })).toThrow()
	})
})

describe("esnappedDueDate", () => {
	it("is at least tomorrow in Manila time", () => {
		const now = new Date("2026-09-28T17:30:00.000Z") // 01:30 on Sep 29 in Manila
		expect(esnappedDueDate(0, now)).toBe("2026-09-30")
		expect(esnappedDueDate(3, now)).toBe("2026-10-02")
	})
})

describe("buildEsnappedBilling", () => {
	it("always fills both address lines (e-Snapped 422s otherwise)", () => {
		expect(buildEsnappedBilling({})).toEqual({
			address1: "Philippines",
			address2: "Philippines",
			countryCode: "PH",
		})
		expect(buildEsnappedBilling({ street: "12 Rizal Ave" })).toEqual({
			address1: "12 Rizal Ave",
			address2: "Philippines",
			countryCode: "PH",
		})
		expect(buildEsnappedBilling({ barangay: "Poblacion", cityProvince: "Makati City" })).toEqual({
			address1: "Poblacion",
			address2: "Makati City",
			countryCode: "PH",
		})
		expect(
			buildEsnappedBilling({
				street: "12 Rizal Ave",
				barangay: "Poblacion",
				cityProvince: "Makati City",
			})
		).toEqual({ address1: "12 Rizal Ave", address2: "Poblacion, Makati City", countryCode: "PH" })
	})
})

describe("buildEsnappedInvoiceRequest", () => {
	const billing = buildEsnappedBilling({ street: "12 Rizal Ave", cityProvince: "Makati City" })

	it("builds a PHP invoice with billing and rejects empty items", () => {
		const customer = buildEsnappedCustomer({ email: "a@b.co", displayName: "Juan Cruz" })
		const body = buildEsnappedInvoiceRequest({
			merchantReference: "A1Z3FA85F6457174562B",
			customer,
			billing,
			items: [{ productName: "x", quantity: 1, unitPrice: 10 }],
			dueDate: "2026-10-01",
		})
		expect(body.currency).toBe("PHP")
		expect(body.billing).toEqual(billing)
		expect(() =>
			buildEsnappedInvoiceRequest({
				merchantReference: "A",
				customer,
				billing,
				items: [],
				dueDate: "2026-10-01",
			})
		).toThrow()
	})
})

describe("wallet credit", () => {
	const items = buildEsnappedQuoteItems([{ name: "Affidavit", feePhp: 300 }], {
		qreditsConsumed: 2,
		qreditsFeePhp: 100,
		processingFeePhp: 0,
		vatPhp: 48,
	})

	it("bills the upload limit upgrade inside the Qredits line, not as its own line", () => {
		expect(items.map(i => [i.productName, i.unitPrice])).toEqual([
			["Notarial fee: Affidavit", 300],
			["Qredits (2)", 100],
			["VAT", 48],
		])
		expect(sumEsnappedItems(items)).toBe(448)
	})

	it("deducts credit from lines in order and never emits a non-positive unitPrice", () => {
		const credited = applyEsnappedCreditToItems(items, 320)

		expect(sumEsnappedItems(credited)).toBe(448 - 320)
		expect(credited.every(i => i.unitPrice > 0)).toBe(true)
		expect(credited.some(i => i.productName.startsWith("Notarial fee"))).toBe(false)
	})

	it("leaves items untouched without credit", () => {
		expect(applyEsnappedCreditToItems(items, 0)).toEqual(items)
	})

	it("states applied credit in the notes", () => {
		const notes = buildEsnappedNotes({
			issuerName: "Juan Dela Cruz",
			companyCode: "A1Z",
			isFirm: false,
			context: "Notarial quote",
			walletCreditPhp: 320,
		})
		expect(notes).toContain("QLegal Wallet credit applied: ₱320")
	})
})
