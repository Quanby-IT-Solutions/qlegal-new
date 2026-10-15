import { describe, expect, it } from "vitest"

import {
	motorVehicleDeedTerms,
	partySeparator,
	restoreMotorVehicleDeedDraft,
} from "@/features/legal-templates/lib/motor-vehicle-deed-wording"
import {
	defaultDeedOfAbsoluteSaleMotorVehicle,
	emptyDeedParty,
} from "@/features/legal-templates/types"

describe("motorVehicleDeedTerms", () => {
	it("uses singular wording for one seller and one buyer", () => {
		const terms = motorVehicleDeedTerms({
			...defaultDeedOfAbsoluteSaleMotorVehicle,
			buyerPronoun: "her",
		})
		expect(terms.sellerSubject).toBe("I")
		expect(terms.seller).toBe("SELLER")
		expect(terms.buyer).toBe("BUYER")
		expect(terms.heirsPronoun).toBe("her")
		expect(terms.warranty).toMatch(/^That I hereby warrant that I am the absolute owner /)
	})

	it("uses plural wording for several sellers and buyers", () => {
		const terms = motorVehicleDeedTerms({
			...defaultDeedOfAbsoluteSaleMotorVehicle,
			sellers: [emptyDeedParty, emptyDeedParty],
			buyers: [emptyDeedParty, emptyDeedParty],
			buyerPronoun: "her",
		})
		expect(terms.sellerSubject).toBe("we")
		expect(terms.seller).toBe("SELLERS")
		expect(terms.sellerReferredTo).toContain("collectively")
		expect(terms.buyer).toBe("BUYERS")
		expect(terms.heirsPronoun).toBe("their")
		expect(terms.warranty).toMatch(/^That we hereby warrant that we are the absolute owners /)
		expect(terms.registration).toMatch(/^That the BUYERS shall/)
	})
})

describe("partySeparator", () => {
	it("joins parties with semicolons and a final 'and'", () => {
		expect([0, 1, 2].map(index => partySeparator(index, 3))).toEqual(["", "; ", "; and "])
		expect(partySeparator(1, 2)).toBe("; and ")
	})
})

describe("restoreMotorVehicleDeedDraft", () => {
	it("migrates drafts saved with single seller/buyer fields", () => {
		const restored = restoreMotorVehicleDeedDraft({
			sellerName: "Roberto L. Castillo",
			sellerCivilStatus: "single",
			buyerName: "Maria Esguerra",
			buyerAddress: "Cebu City",
			witness1Name: "Dennis Villareal",
			witness2Name: "Grace Tan",
			vehicleMake: "Toyota",
		})
		expect(restored.sellers).toEqual([
			{ ...emptyDeedParty, name: "Roberto L. Castillo", civilStatus: "single" },
		])
		expect(restored.buyers[0]).toMatchObject({ name: "Maria Esguerra", address: "Cebu City" })
		expect(restored.witnesses).toEqual(["Dennis Villareal", "Grace Tan"])
		expect(restored.vehicleMake).toBe("Toyota")
	})

	it("keeps party lists from current drafts", () => {
		const sellers = [
			{ ...emptyDeedParty, name: "A" },
			{ ...emptyDeedParty, name: "B" },
		]
		const restored = restoreMotorVehicleDeedDraft({
			sellers,
			buyers: [emptyDeedParty],
			witnesses: ["W1", "W2", "W3"],
		})
		expect(restored.sellers).toEqual(sellers)
		expect(restored.witnesses).toEqual(["W1", "W2", "W3"])
	})
})
