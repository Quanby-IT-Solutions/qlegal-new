import { describe, expect, it } from "vitest"

import {
	absoluteSaleTerms,
	consentingSpouses,
	marginColumns,
	marginSigners,
	restoreAbsoluteSaleDraft,
	salePartyClause,
} from "@/features/legal-templates/lib/deed-of-absolute-sale-wording"
import {
	defaultDeedOfAbsoluteSale,
	emptyDeedSaleParty,
	type DeedSaleParty,
} from "@/features/legal-templates/types"

const ricardo: DeedSaleParty = {
	name: "Ricardo M. Villanueva",
	citizenship: "Filipino",
	civilStatus: "married",
	spouseName: "Elena S. Villanueva",
	address: "112 A.C. Cortes Avenue, Mandaue City, Cebu",
}
const antonio: DeedSaleParty = {
	...emptyDeedSaleParty,
	name: "Antonio R. Bautista",
	address: "27 Gorordo Avenue, Cebu City",
}

describe("salePartyClause", () => {
	it("names the spouse of a married party", () => {
		expect(salePartyClause(ricardo)).toBe(
			"RICARDO M. VILLANUEVA, of legal age, Filipino, married to ELENA S. VILLANUEVA, with residence and postal address at 112 A.C. Cortes Avenue, Mandaue City, Cebu"
		)
	})

	it("states the civil status of an unmarried party", () => {
		expect(salePartyClause(antonio)).toContain("of legal age, Filipino, single, with residence")
	})
})

describe("absoluteSaleTerms", () => {
	it("uses singular wording for one seller and one buyer", () => {
		const terms = absoluteSaleTerms({
			...defaultDeedOfAbsoluteSale,
			sellers: [ricardo],
			buyers: [antonio],
		})
		expect(terms.registeredOwner).toBe("the SELLER is the registered owner")
		expect(terms.offer).toContain("the BUYER has offered to buy and the SELLER has agreed")
		expect(terms.conveys).toBe("does hereby")
		expect(terms.warranty).toMatch(/^The SELLER hereby warrants .* and declares /)
		expect(terms.acceptance).toBe(
			"The BUYER hereby accepts this sale and agrees to all the terms and conditions provided herein."
		)
		expect(terms.consentHeading).toBe("WITH MY MARITAL CONSENT:")
	})

	it("uses plural wording for several sellers and buyers", () => {
		const terms = absoluteSaleTerms({
			...defaultDeedOfAbsoluteSale,
			sellers: [ricardo, { ...ricardo, spouseName: "Ana Villanueva" }],
			buyers: [antonio, antonio],
			sellerPronoun: "his",
		})
		expect(terms.seller).toBe("SELLERS")
		expect(terms.sellerPronoun).toBe("their")
		expect(terms.buyerPronoun).toBe("their")
		expect(terms.registeredOwner).toBe("the SELLERS are the registered owners")
		expect(terms.offer).toContain("the BUYERS have offered to buy and the SELLERS have agreed")
		expect(terms.conveys).toBe("do hereby")
		expect(terms.consentHeading).toBe("WITH OUR MARITAL CONSENT:")
	})
})

describe("consentingSpouses", () => {
	it("lists only married sellers with a spouse named", () => {
		const spouses = consentingSpouses({
			...defaultDeedOfAbsoluteSale,
			sellers: [antonio, ricardo, { ...ricardo, spouseName: "" }],
		})
		expect(spouses.map(({ index }) => index)).toEqual([1])
	})
})

describe("restoreAbsoluteSaleDraft", () => {
	it("migrates drafts saved by the earlier single-seller template", () => {
		const restored = restoreAbsoluteSaleDraft({
			sellerName: "Juan Cruz",
			sellerMaritalStatus: "married",
			buyerName: "Maria Santos",
			propertyTCT: "T-123",
			propertyLocation: "Legazpi City",
			propertyArea: "300",
			price: "4200000",
			witness1Name: "W1",
			witness2Name: "W2",
		})
		expect(restored.sellers[0]).toMatchObject({ name: "Juan Cruz", civilStatus: "married" })
		expect(restored.buyers[0]?.name).toBe("Maria Santos")
		expect(restored.tctNo).toBe("T-123")
		expect(restored.areaInFigures).toBe("300")
		expect(restored.priceInFigures).toBe("4200000")
		expect(restored.witnesses).toEqual(["W1", "W2"])
	})
})

describe("margin signatures", () => {
	it("lists sellers, consenting spouses, buyers, then witnesses", () => {
		const roles = marginSigners({
			...defaultDeedOfAbsoluteSale,
			sellers: [ricardo],
			buyers: [antonio],
			witnesses: ["W1", "W2"],
		}).map(signer => signer.role)
		expect(roles).toEqual(["Seller", "Spouse", "Buyer", "Witness", "Witness"])
	})

	it("starts a new column after every ten signers", () => {
		const signers = Array.from({ length: 23 }, (_, i) => i)
		expect(marginColumns(signers).map(column => column.length)).toEqual([10, 10, 3])
		expect(marginColumns([])).toEqual([])
	})
})
