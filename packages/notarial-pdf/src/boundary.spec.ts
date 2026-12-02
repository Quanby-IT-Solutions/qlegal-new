import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

const FORBIDDEN: Array<{ label: string; matches: (specifier: string) => boolean }> = [
	{
		label: "@repo/db",
		matches: specifier => specifier === "@repo/db" || specifier.startsWith("@repo/db/"),
	},
	{
		label: "@repo/auth",
		matches: specifier => specifier === "@repo/auth" || specifier.startsWith("@repo/auth/"),
	},
	{
		label: "drizzle-orm",
		matches: specifier => specifier === "drizzle-orm" || specifier.startsWith("drizzle-orm/"),
	},
	{
		label: "@nestjs/*",
		matches: specifier => specifier.startsWith("@nestjs/"),
	},
	{
		label: "@supabase/*",
		matches: specifier => specifier.startsWith("@supabase/"),
	},
	{
		label: "apps/*",
		matches: specifier => specifier === "apps" || specifier.startsWith("apps/"),
	},
]

const FROM_SPECIFIER = /\bfrom\s*["']([^"']+)["']/g
const SIDE_EFFECT_IMPORT = /\bimport\s*["']([^"']+)["']/g
const DYNAMIC_IMPORT = /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g

function sourceFiles(dir: string): string[] {
	const files: string[] = []
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name)
		if (entry.isDirectory()) files.push(...sourceFiles(full))
		else if (entry.name.endsWith(".ts")) files.push(full)
	}
	return files
}

function specifiersIn(text: string): string[] {
	return [
		...text.matchAll(FROM_SPECIFIER),
		...text.matchAll(SIDE_EFFECT_IMPORT),
		...text.matchAll(DYNAMIC_IMPORT),
	].map(match => match[1]!)
}

describe("@repo/notarial-pdf dependency boundary", () => {
	it("fails when source imports the host backend, Drizzle, Nest, or Supabase", () => {
		const violations: string[] = []
		for (const file of sourceFiles(path.join(PACKAGE_ROOT, "src"))) {
			const text = readFileSync(file, "utf8")
			for (const specifier of specifiersIn(text)) {
				const hit = FORBIDDEN.find(rule => rule.matches(specifier))
				if (hit) violations.push(`${path.relative(PACKAGE_ROOT, file)} imports ${hit.label}`)
			}
		}
		expect(violations).toEqual([])
	})

	it("declares pdf-lib, qrcode, and @repo/contracts as its only runtime dependencies", () => {
		const manifest = JSON.parse(readFileSync(path.join(PACKAGE_ROOT, "package.json"), "utf8")) as {
			dependencies?: Record<string, string>
		}
		expect(Object.keys(manifest.dependencies ?? {}).sort()).toEqual([
			"@repo/qsign-contracts",
			"pdf-lib",
			"qrcode",
		])
	})
})
