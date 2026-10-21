import { env } from "@/config/env.config"

import { getCountryFromCoordinates } from "./google-maps-geocode"

jest.mock("@/config/env.config", () => ({
	env: {
		GOOGLE_MAPS_API_KEY: undefined as string | undefined,
	},
}))

describe("getCountryFromCoordinates", () => {
	const originalFetch = global.fetch

	beforeEach(() => {
		Object.assign(env, { GOOGLE_MAPS_API_KEY: undefined })
	})

	afterEach(() => {
		global.fetch = originalFetch
	})

	it("uses OSM first and skips Google when OSM succeeds", async () => {
		const fetchMock = jest.fn().mockResolvedValue({
			ok: true,
			json: async () => ({
				display_name: "Manila, Philippines",
				address: { country: "Philippines", country_code: "ph", city: "Manila" },
			}),
		})
		global.fetch = fetchMock as unknown as typeof fetch

		const result = await getCountryFromCoordinates(14.55, 120.99)
		expect(result.countryCode).toBe("PH")
		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect(String(fetchMock.mock.calls[0]?.[0])).toContain("nominatim.openstreetmap.org")
	})

	it("falls back to Google only when OSM fails and a key is configured", async () => {
		Object.assign(env, { GOOGLE_MAPS_API_KEY: "test-google-key" })
		const fetchMock = jest
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ display_name: "Ocean", address: {} }),
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					status: "OK",
					results: [
						{
							formatted_address: "Manila, Philippines",
							address_components: [
								{ long_name: "Philippines", short_name: "PH", types: ["country"] },
							],
							geometry: { location: { lat: 14.55, lng: 120.99 } },
						},
					],
				}),
			})
		global.fetch = fetchMock as unknown as typeof fetch

		const result = await getCountryFromCoordinates(14.55, 120.99)
		expect(result.countryCode).toBe("PH")
		expect(fetchMock).toHaveBeenCalledTimes(2)
		expect(String(fetchMock.mock.calls[1]?.[0])).toContain("maps.googleapis.com")
	})

	it("returns OSM error when both providers fail (not Google billing errors)", async () => {
		Object.assign(env, { GOOGLE_MAPS_API_KEY: "bad-key" })
		const fetchMock = jest
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ display_name: "Ocean", address: {} }),
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					status: "REQUEST_DENIED",
					error_message: "You must enable Billing on the Google Cloud Project",
					results: [],
				}),
			})
		global.fetch = fetchMock as unknown as typeof fetch

		const result = await getCountryFromCoordinates(14.55, 120.99)
		expect(result.countryCode).toBeNull()
		expect(result.error?.status).toBe("ZERO_RESULTS")
	})
})
