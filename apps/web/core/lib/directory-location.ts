import reference from "./directory-locations.json"

type LocationInput = { city?: string | null; province?: string | null }
type DirectoryLocation = { value: string; label: string; city: string; province: string }
type DirectoryArea = { value: string; name: string }

function key(value: string): string {
	return value
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.replace(/\bst\.?\s+/g, "saint ")
		.replace(/\bsta\.?\s+/g, "santa ")
		.replace(/\bsto\.?\s+/g, "santo ")
		.replace(/[^a-z0-9]+/g, " ")
		.trim()
}

function cityKey(value: string): string {
	return key(value)
		.replace(/^city of /, "")
		.replace(/ city$/, "")
}

// Country and service coverage are not city/province identities. Discard only
// whole known phrases, preserving valid cities alongside these legacy values.
const NON_LOCALITY_LABELS = new Set(
	[
		"Philippines",
		"The Philippines",
		"Republic of the Philippines",
		"PH",
		"PHL",
		"Nationwide",
		"Nationwide Philippines",
		"Anywhere in the Philippines",
		"Any where in the Philippines",
		"Philippines and International",
		"Philippines & International",
	].map(key)
)

const citiesByName = new Map<string, DirectoryLocation[]>()
const regionByCode = new Map<string, string>()
const provinceNames = new Set(reference.provinces.map(area => area[1]))
for (const [code, city, province, region] of reference.locations) {
	if (!code || !city || !province || !region) continue
	const location = { value: code, label: `${city}, ${province}`, city, province }
	const name = cityKey(city)
	citiesByName.set(name, [...(citiesByName.get(name) ?? []), location])
	regionByCode.set(code, region)
}

const provincesByName = new Map<string, DirectoryArea>()
const regionCodeByProvince = new Map(
	reference.provinces.map(([code, name]) => [key(name!), code!.slice(0, 2)])
)
for (const [code, name] of [...reference.provinces, ...reference.regions]) {
	if (code && name) {
		provincesByName.set(key(name), {
			value: code,
			name,
		})
	}
}
for (const alias of ["NCR", "National Capital Region", "National Capital Region (NCR)"]) {
	provincesByName.set(key(alias), provincesByName.get(key("Metro Manila"))!)
}

// Accept common shortened region names as context, without making e.g. bare
// "Davao" override the city with a region-only match.
const regionAliases = new Map<string, DirectoryArea>()
for (const [, name] of reference.regions) {
	if (!name) continue
	const region = provincesByName.get(key(name))
	if (region && name.endsWith(" Region")) {
		regionAliases.set(key(name.replace(/ Region$/, "")), region)
	}
}

function contextArea(value: string) {
	return provincesByName.get(key(value)) ?? regionAliases.get(key(value))
}

function splitLocalityContext(value: string): string[] {
	// Preserve exact locality names first, including ambiguous names. Only split
	// comma-free text if both the city/municipality and trailing area are known.
	if (citiesByName.has(cityKey(value)) || contextArea(value)) return [value]
	const words = value.split(" ")
	for (let index = words.length - 1; index > 0; index--) {
		const city = words.slice(0, index).join(" ")
		const area = words.slice(index).join(" ")
		if (citiesByName.has(cityKey(city)) && contextArea(area)) return [city, area]
	}
	return [value]
}

/** Resolve city/municipality identities only; broader areas are matching context, never results. */
export function getDirectoryLocation(input: LocationInput): DirectoryLocation | null {
	// Also accepts the API's legacy comma-split cityProvince value.
	const parts = [input.city, input.province]
		.flatMap(value => (value ?? "").split(","))
		.map(value => value.trim().replace(/\s+/g, " "))
		.filter(value => value && !NON_LOCALITY_LABELS.has(key(value)))
	if (parts[0]) parts.splice(0, 1, ...splitLocalityContext(parts[0]))
	const [city, ...context] = parts
	if (!city) return null

	const isExplicitCity = /\bcity\b/i.test(city)
	const provinceOrRegion = provincesByName.get(key(city))
	// A province name alone does not establish that the professional is in its namesake city.
	if (!context.length && !isExplicitCity && provinceOrRegion) return null

	let candidates = citiesByName.get(cityKey(city)) ?? []
	if (isExplicitCity) candidates = candidates.filter(item => /\bcity\b/i.test(item.city))
	if (context.length) {
		const contextKeys = context.map(value => {
			const area = contextArea(value)
			return key(area?.name ?? value)
		})
		const scoped = candidates.filter(item =>
			contextKeys.some(
				value => value === key(item.province) || value === key(regionByCode.get(item.value) ?? "")
			)
		)
		if (scoped.length === 1) return scoped[0]!
		// Independent cities have region parents in PSGC. Accept a legacy province as
		// regional context only when it belongs to that city's region; never display it
		// as an administrative parent or accept a province from a different region.
		if (
			candidates.length === 1 &&
			!provinceNames.has(candidates[0]!.province) &&
			contextKeys.some(
				value => regionCodeByProvince.get(value) === candidates[0]!.value.slice(0, 2)
			)
		) {
			return candidates[0]!
		}
		if (candidates.length > 0) return null
	}
	if (candidates.length === 1) return candidates[0]!
	if (candidates.length > 1) return null
	return null
}

export function getDirectoryLocationOptions(entries: readonly LocationInput[]) {
	const options = new Map<string, { value: string; label: string }>()
	for (const entry of entries) {
		const location = getDirectoryLocation(entry)
		if (location) options.set(location.value, { value: location.value, label: location.label })
	}
	return [...options.values()].toSorted((a, b) => a.label.localeCompare(b.label, "en-PH"))
}

export function formatDirectoryLocation(input: LocationInput): string {
	return getDirectoryLocation(input)?.label ?? "Location not specified"
}
