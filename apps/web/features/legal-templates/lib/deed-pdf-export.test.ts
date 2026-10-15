import { PDFDocument } from "pdf-lib"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	exportDeedOfAbsoluteSale,
	exportDeedOfAbsoluteSaleMotorVehicle,
} from "@/features/legal-templates/lib/deed-pdf-export"
import {
	defaultDeedOfAbsoluteSale,
	defaultDeedOfAbsoluteSaleMotorVehicle,
	emptyDeedParty,
	emptyDeedSaleParty,
	type DeedOfAbsoluteSaleData,
	type DeedOfAbsoluteSaleMotorVehicleData,
} from "@/features/legal-templates/types"

let exported: Uint8Array | undefined

beforeEach(() => {
	exported = undefined
	const save = PDFDocument.prototype.save
	vi.spyOn(PDFDocument.prototype, "save").mockImplementation(async function (this: PDFDocument) {
		exported = await save.call(this)
		return exported
	})
	vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test")
	vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {})
	vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
})

afterEach(() => {
	vi.restoreAllMocks()
})

function deedWith(people: number): DeedOfAbsoluteSaleMotorVehicleData {
	const parties = (role: string) =>
		Array.from({ length: people }, (_, i) => ({
			...emptyDeedParty,
			name: `${role} Number ${i + 1}`,
			address: `${i + 1} Rizal Street, Barangay Poblacion, Legazpi City, Albay`,
		}))
	return {
		...defaultDeedOfAbsoluteSaleMotorVehicle,
		sellers: parties("Seller"),
		buyers: parties("Buyer"),
		witnesses: Array.from({ length: people }, (_, i) => `Witness Number ${i + 1}`),
		priceInFigures: "650,000.00",
		priceInWords: "SIX HUNDRED FIFTY THOUSAND PESOS",
		executionDate: "18th day of August, 2026",
		executionPlace: "Legazpi City, Albay",
	}
}

async function exportedPageCount(data: DeedOfAbsoluteSaleMotorVehicleData) {
	await exportDeedOfAbsoluteSaleMotorVehicle(data)
	return (await PDFDocument.load(exported!)).getPageCount()
}

/** The sample deed: one married seller, one buyer, two witnesses, with a technical description. */
function absoluteSaleWith(people: number): DeedOfAbsoluteSaleData {
	return {
		...defaultDeedOfAbsoluteSale,
		executionPlace: "Mandaue City, Cebu",
		executionDate: "18th day of August, 2026",
		sellers: Array.from({ length: people }, (_, i) => ({
			name: `Seller Number ${i + 1}`,
			citizenship: "Filipino",
			civilStatus: "married",
			spouseName: `Spouse Number ${i + 1}`,
			address: `${i + 1} A.C. Cortes Avenue, Brgy. Ibabao-Estancia, Mandaue City, Cebu`,
		})),
		buyers: Array.from({ length: people }, (_, i) => ({
			...emptyDeedSaleParty,
			name: `Buyer Number ${i + 1}`,
			address: `${i + 1} Gorordo Avenue, Brgy. Lahug, Cebu City`,
		})),
		propertyLocation: "Brgy. Tabok, Mandaue City, Cebu",
		tctNo: "123-2021004817",
		registryOfDeeds: "Mandaue City",
		areaInFigures: "300",
		areaInWords: "THREE HUNDRED",
		technicalDescription:
			"A parcel of land (Lot 12, Block 7 of the subdivision plan Psd-07-061245), situated in Brgy. Tabok, Mandaue City, Province of Cebu. Bounded on the NE., along line 1-2 by Lot 11, Block 7; on the SE., along line 2-3 by Road Lot 3 (8.00 m. wide); on the SW., along line 3-4 by Lot 13, Block 7; and on the NW., along line 4-1 by Lot 20, Block 7. Beginning at a point marked 1 on plan, being N. 52 deg. 14 min. E., 1,108.42 m. from BLLM No. 1, Mandaue Cadastre; containing an area of THREE HUNDRED (300) SQUARE METERS, more or less.",
		priceInFigures: "4,200,000.00",
		priceInWords: "FOUR MILLION TWO HUNDRED THOUSAND PESOS",
		witnesses: Array.from({ length: Math.max(2, people) }, (_, i) => `Witness Number ${i + 1}`),
	}
}

describe("exportDeedOfAbsoluteSaleMotorVehicle", () => {
	it("fits one seller, one buyer, and two witnesses on a single page", async () => {
		expect(await exportedPageCount({ ...deedWith(1), witnesses: ["W1", "W2"] })).toBe(1)
	})

	it("continues onto further pages when there are many parties and signers", async () => {
		expect(await exportedPageCount(deedWith(4))).toBe(2)
		expect(await exportedPageCount(deedWith(8))).toBeGreaterThan(2)
	})
})

describe("exportDeedOfAbsoluteSale", () => {
	async function pages(data: DeedOfAbsoluteSaleData) {
		await exportDeedOfAbsoluteSale(data)
		return (await PDFDocument.load(exported!)).getPageCount()
	}

	it("lays the sample deed out on at most two pages", async () => {
		expect(await pages(absoluteSaleWith(1))).toBeLessThanOrEqual(2)
	})

	it("continues onto further pages when there are many parties and signers", async () => {
		expect(await pages(absoluteSaleWith(6))).toBeGreaterThan(2)
	})

	it("adds marginal signatures without changing the page flow", async () => {
		await exportDeedOfAbsoluteSale(absoluteSaleWith(1), { marginSignatures: true })
		const withMargins = await PDFDocument.load(exported!)
		expect(withMargins.getPageCount()).toBe(await pages(absoluteSaleWith(1)))
	})
})
