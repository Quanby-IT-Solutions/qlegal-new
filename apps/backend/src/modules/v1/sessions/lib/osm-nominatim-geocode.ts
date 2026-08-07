import { Logger } from "@nestjs/common"

import type { GeocodingLookupResult, ParsedAddress } from "./google-maps-geocode"

const log = new Logger("LocationGeocodeOsm")

interface NominatimAddress {
	road?: string
	house_number?: string
	suburb?: string
	neighbourhood?: string
	village?: string
	city?: string
	town?: string
	municipality?: string
	county?: string
	state?: string
	country?: string
	country_code?: string
}

interface NominatimReverseResponse {
	display_name?: string
	address?: NominatimAddress
	error?: string
}

function parseNominatimAddress(
	address: NominatimAddress | undefined,
	displayName: string | undefined
): ParsedAddress {
	if (!address) {
		return {
			homeStreet: null,
			barangay: null,
			cityProvince: null,
			fullAddress: displayName ?? null,
		}
	}

	const homeStreet = [address.house_number, address.road].filter(Boolean).join(" ").trim() || null
	const barangay = address.suburb || address.neighbourhood || address.village || null
	const city = address.city || address.town || address.municipality || address.county || ""
	const province = address.state || ""
	const cityProvince = [city, province].filter(Boolean).join(", ").trim() || null

	return {
		homeStreet,
		barangay,
		cityProvince,
		fullAddress: displayName ?? null,
	}
}

/**
 * Reverse-geocode via OpenStreetMap Nominatim when Google Maps is unavailable.
 * Must send a descriptive User-Agent per Nominatim usage policy.
 */
export async function getCountryFromCoordinatesViaOsm(
	lat: number,
	lng: number
): Promise<GeocodingLookupResult> {
	try {
		const url = new URL("https://nominatim.openstreetmap.org/reverse")
		url.searchParams.set("lat", String(lat))
		url.searchParams.set("lon", String(lng))
		url.searchParams.set("format", "json")
		url.searchParams.set("addressdetails", "1")

		const response = await fetch(url, {
			headers: {
				"Accept": "application/json",
				"User-Agent": "QuanbyLegal/1.0 (location-verification; https://quanbylegal.com)",
			},
			signal: AbortSignal.timeout(8_000),
		})

		if (!response.ok) {
			log.error(`Nominatim HTTP ${response.status}`)
			return {
				countryCode: null,
				countryName: null,
				formattedAddress: null,
				parsedAddress: null,
				error: {
					status: "HTTP_ERROR",
					statusCode: response.status,
					message: "OpenStreetMap Nominatim HTTP request failed",
				},
			}
		}

		const data = (await response.json()) as NominatimReverseResponse
		if (data.error || !data.address?.country_code) {
			log.error(`Nominatim reverse geocode failed: ${data.error ?? "no country"}`)
			return {
				countryCode: null,
				countryName: null,
				formattedAddress: data.display_name ?? null,
				parsedAddress: null,
				error: {
					status: "ZERO_RESULTS",
					message: data.error ?? "Nominatim returned no country for coordinates",
				},
			}
		}

		const countryCode = data.address.country_code.toUpperCase()
		const formattedAddress = data.display_name ?? null
		const parsedAddress = parseNominatimAddress(data.address, data.display_name)

		return {
			countryCode,
			countryName: data.address.country ?? null,
			formattedAddress,
			parsedAddress,
		}
	} catch (error) {
		log.error("Nominatim reverse geocode error", error)
		return {
			countryCode: null,
			countryName: null,
			formattedAddress: null,
			parsedAddress: null,
			error: {
				status: "NETWORK_ERROR",
				message: error instanceof Error ? error.message : "Unknown Nominatim error",
			},
		}
	}
}
