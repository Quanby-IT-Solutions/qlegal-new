/** Refresh the bundled PSGC lookup; review the diff before deploying. */
import { writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { format, resolveConfig } from "prettier"

const commit = "f4c7e1ffd7ba4eb3bf216544a5022ce7c7771362"
const base = `https://raw.githubusercontent.com/alkevintan/psgc-rb/${commit}`
interface Area {
	code: string
	name: string
}

async function readAreas(file: string): Promise<Area[]> {
	const response = await fetch(`${base}/data/${file}.json`)
	if (!response.ok) throw new Error(`PSGC download failed: ${response.status}`)
	return (await response.json()) as Area[]
}

const [cities, provinces, regions, licenseResponse] = await Promise.all([
	readAreas("cities_municipalities"),
	readAreas("provinces"),
	readAreas("regions"),
	fetch(`${base}/LICENSE`),
])
if (!licenseResponse.ok) throw new Error("Could not download PSGC license")

function regionName(area: Area): string {
	if (area.code.startsWith("13")) return "Metro Manila"
	return area.name
		.replace(/^Region [IVX]+(?:-[AB])? \((.+)\)$/, "$1")
		.replace(/ \((?:CAR|NIR|BARMM)\)$/, "")
}

function cityName(name: string): string {
	// Keep source spelling; use a consistent city suffix and remove old-name notes.
	return name.replace(/ \(.+\)$/, "").replace(/^City of (.+)$/, "$1 City")
}

const locations = cities
	// Manila's sub-municipal districts are not separate city filter choices.
	.filter(area => !area.code.startsWith("13806") || area.code === "1380600000")
	.map(area => {
		const province = provinces.find(item => item.code.slice(0, 5) === area.code.slice(0, 5))
		const region = regions.find(item => item.code.slice(0, 2) === area.code.slice(0, 2))
		if (!region) throw new Error(`Missing PSGC region for ${area.code}`)
		return [
			area.code,
			cityName(area.name),
			province?.name ?? regionName(region),
			regionName(region),
		]
	})

const data = {
	source: "https://github.com/alkevintan/psgc-rb",
	upstreamCommit: commit,
	publication: "PSA PSGC 1Q 2026",
	// Each location: [PSGC code, city/municipality, province or region, region].
	locations,
	provinces: provinces.map(area => [area.code, area.name]),
	regions: regions.map(area => [area.code, regionName(area)]),
}
const dataPath = fileURLToPath(new URL("../core/lib/directory-locations.json", import.meta.url))
await writeFile(
	dataPath,
	await format(JSON.stringify(data), { ...(await resolveConfig(dataPath)), parser: "json" })
)
await writeFile(
	fileURLToPath(new URL("../core/lib/directory-locations.LICENSE.txt", import.meta.url)),
	`PSGC lookup adapted from ${data.source} at ${commit}.\nSource publication: ${data.publication}.\nNames converted to city-suffix display format; Manila sub-municipal districts omitted.\n\n${await licenseResponse.text()}`
)
