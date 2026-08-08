import { getCountryFromCoordinatesViaOsm } from "./osm-nominatim-geocode"

describe("getCountryFromCoordinatesViaOsm", () => {
	const originalFetch = global.fetch

	afterEach(() => {
		global.fetch = originalFetch
	})

	it("returns country code from Nominatim", async () => {
		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			json: async () => ({
				display_name: "Manila, Metro Manila, Philippines",
				address: {
					city: "Manila",
					state: "Metro Manila",
					country: "Philippines",
					country_code: "ph",
					road: "Roxas Boulevard",
					suburb: "Malate",
				},
			}),
		}) as unknown as typeof fetch

		const result = await getCountryFromCoordinatesViaOsm(14.55, 120.99)
		expect(result.countryCode).toBe("PH")
		expect(result.countryName).toBe("Philippines")
		expect(result.formattedAddress).toContain("Manila")
		expect(result.parsedAddress?.barangay).toBe("Malate")
		expect(result.error).toBeUndefined()
	})

	it("maps missing country to ZERO_RESULTS", async () => {
		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			json: async () => ({ display_name: "Somewhere", address: {} }),
		}) as unknown as typeof fetch

		const result = await getCountryFromCoordinatesViaOsm(0, 0)
		expect(result.countryCode).toBeNull()
		expect(result.error?.status).toBe("ZERO_RESULTS")
	})
})
