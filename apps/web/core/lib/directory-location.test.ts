import { describe, expect, it } from "vitest"

import {
	formatDirectoryLocation,
	getDirectoryLocation,
	getDirectoryLocationOptions,
} from "./directory-location"
import reference from "./directory-locations.json"

describe("directory locations", () => {
	it.each([
		{ city: "legazpi city bicol" },
		{ city: "Legazpi City, Bicol" },
		{ city: "LEGAZPI CITY", province: "Bicol" },
		{ city: "Legazpi City Bicol Region" },
		{ city: "Legazpi Albay" },
	])("recognizes city and regional context in $city", input => {
		expect(formatDirectoryLocation(input)).toBe("Legazpi City, Albay")
		expect(getDirectoryLocation(input)?.value).toBe("0500506000")
	})

	it("deduplicates Legazpi province and region variants in the fetched options", () => {
		expect(
			getDirectoryLocationOptions([
				{ city: "legazpi city bicol" },
				{ city: "City of Legazpi", province: "Albay" },
				{ city: "Legazpi City", province: "Bicol Region" },
			])
		).toEqual([{ value: "0500506000", label: "Legazpi City, Albay" }])
	})

	it("rejects conflicting regions and extra address text in comma-free input", () => {
		expect(getDirectoryLocation({ city: "Legazpi City Central Visayas" })).toBeNull()
		expect(getDirectoryLocation({ city: "388 North Road Legazpi City Bicol" })).toBeNull()
		expect(formatDirectoryLocation({ city: "Davao" })).toBe("Davao City, Davao Region")
	})

	it.each(["Makati", "MAKATI CITY", "City of Makati", "  Makati   City  "])(
		"normalizes %s to a specific city and administrative parent",
		city => {
			expect(formatDirectoryLocation({ city })).toBe("Makati City, Metro Manila")
		}
	)

	it("normalizes accents, city prefixes, and NCR aliases", () => {
		expect(formatDirectoryLocation({ city: "las pinas", province: "NCR" })).toBe(
			"Las Piñas City, Metro Manila"
		)
	})

	it("uses a region for independent cities instead of inventing a parent province", () => {
		expect(formatDirectoryLocation({ city: "ILOILO CITY", province: "Iloilo" })).toBe(
			"Iloilo City, Western Visayas"
		)
		expect(formatDirectoryLocation({ city: "CEBU CITY", province: "Cebu" })).toBe(
			"Cebu City, Central Visayas"
		)
	})

	it("supports the legacy comma-split response and country suffix", () => {
		expect(
			formatDirectoryLocation({ city: "Cabanatuan City", province: "Nueva Ecija, Philippines" })
		).toBe("Cabanatuan City, Nueva Ecija")
		expect(formatDirectoryLocation({ city: "Cabanatuan City, Nueva Ecija" })).toBe(
			"Cabanatuan City, Nueva Ecija"
		)
	})

	it.each([
		"Philippines",
		" PHILIPPINES ",
		"The Philippines",
		"Republic of the Philippines",
		"Philippines and International",
		"Philippines & International",
		"Nationwide",
		"Nationwide Philippines",
		"PH",
		"PHL",
	])("keeps country/service entry %s out of city filters", city => {
		expect(getDirectoryLocationOptions([{ city }, { province: city }])).toEqual([])
		expect(formatDirectoryLocation({ city })).toBe("Location not specified")
	})

	it("preserves a known city when a country or coverage phrase is also supplied", () => {
		expect(
			formatDirectoryLocation({ city: "Legazpi City", province: "Republic of the Philippines" })
		).toBe("Legazpi City, Albay")
		expect(
			formatDirectoryLocation({ city: "Makati City", province: "Philippines and International" })
		).toBe("Makati City, Metro Manila")
	})

	it("builds specific city options from a mixture of city and country-only profiles", () => {
		expect(
			getDirectoryLocationOptions([
				{ city: "Philippines" },
				{ city: "Republic of the Philippines" },
				{ city: "Philippines and International" },
				{ city: "Pasig City", province: "Philippines" },
			])
		).toEqual([{ value: "1381200000", label: "Pasig City, Metro Manila" }])
	})

	it("keeps same-named municipalities distinct by province", () => {
		const first = getDirectoryLocation({ city: "San Jose", province: "Batangas" })
		const second = getDirectoryLocation({ city: "San Jose", province: "Occidental Mindoro" })
		expect(first?.label).toBe("San Jose, Batangas")
		expect(second?.label).toBe("San Jose, Occidental Mindoro")
		expect(first?.value).not.toBe(second?.value)
		expect(getDirectoryLocation({ city: "San Jose" })).toBeNull()
	})

	it("requires an identifiable city instead of displaying a province as a city", () => {
		expect(getDirectoryLocation({ city: "Batangas" })).toBeNull()
		expect(formatDirectoryLocation({ city: "Batangas City" })).toBe("Batangas City, Batangas")
		expect(formatDirectoryLocation({ province: "Camarines Sur" })).toBe("Location not specified")
	})

	it("never offers a province or region alone as a specific city option", () => {
		const areaOnlyEntries = [...reference.provinces, ...reference.regions].flatMap(([, name]) => [
			{ city: name },
			{ province: name },
		])
		expect(getDirectoryLocationOptions(areaOnlyEntries)).toEqual([])
	})

	it("does not fall back to province or region when a city is invalid or ambiguous", () => {
		expect(getDirectoryLocation({ city: "388 North Road", province: "Cebu" })).toBeNull()
		expect(getDirectoryLocation({ city: "Unknown", province: "Albay" })).toBeNull()
		expect(getDirectoryLocation({ city: "San Jose", province: "Central Luzon" })).toBeNull()
		expect(getDirectoryLocation({ city: "Bicol" })).toBeNull()
	})

	it("includes only specific localities when fetched profiles contain mixed location levels", () => {
		const entries = [
			{ city: "Batangas" },
			{ city: "Bicol" },
			{ city: "Metro Manila" },
			{ city: "Philippines" },
			{ city: "Unknown", province: "Albay" },
			{ city: "Legazpi City Bicol" },
			{ city: "Makati" },
			{ city: "MAKATI CITY", province: "NCR" },
			{ city: "San Jose", province: "Batangas" },
		]
		expect(getDirectoryLocationOptions(entries).map(option => option.label)).toEqual([
			"Legazpi City, Albay",
			"Makati City, Metro Manila",
			"San Jose, Batangas",
		])
	})

	it.each([
		"fhdsuafsad",
		"388 North Road",
		"Any where in the Philippines",
		"Anywhere in the Philippines",
		"",
	])("excludes unknown or nonspecific location %s from filter options", city => {
		expect(getDirectoryLocation({ city })).toBeNull()
		expect(formatDirectoryLocation({ city })).toBe("Location not specified")
	})

	it("does not merge conflicting or ambiguous city/province pairs", () => {
		expect(getDirectoryLocation({ city: "San Jose", province: "Cebu" })).toBeNull()
		expect(getDirectoryLocation({ city: "Cabanatuan City", province: "Batanes" })).toBeNull()
		expect(getDirectoryLocation({ city: "Makati City", province: "Batanes" })).toBeNull()
		expect(getDirectoryLocation({ city: "Cebu City", province: "Batanes" })).toBeNull()
	})

	it("deduplicates aliases by PSGC code and sorts only locations found in fetched entries", () => {
		const options = getDirectoryLocationOptions([
			{ city: "MAKATI CITY" },
			{ city: "Cebu City" },
			{ city: "City of Makati", province: "NCR" },
			{ city: "388 North Road" },
		])
		expect(options.map(option => option.label)).toEqual([
			"Cebu City, Central Visayas",
			"Makati City, Metro Manila",
		])
		expect(options.every(option => /^\d{10}$/.test(option.value))).toBe(true)
	})
})
