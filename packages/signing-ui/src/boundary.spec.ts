import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const SRC = path.join(PACKAGE_ROOT, "src")

const FORBIDDEN: Array<{ label: string; matches: (specifier: string) => boolean }> = [
	{
		label: "better-auth",
		matches: specifier =>
			specifier === "better-auth" ||
			specifier.startsWith("better-auth/") ||
			specifier === "@repo/auth" ||
			specifier.startsWith("@repo/auth/"),
	},
	{
		label: "next",
		matches: specifier =>
			specifier === "next" || specifier.startsWith("next/") || specifier.startsWith("next-"),
	},
	{
		label: "react-router",
		matches: specifier => specifier === "react-router" || specifier.startsWith("react-router/"),
	},
	{
		label: "Qsign API hooks",
		matches: specifier =>
			specifier.startsWith("@orpc/") ||
			specifier === "@tanstack/react-query" ||
			specifier.startsWith("@tanstack/react-query/"),
	},
	{
		label: "apps/*",
		matches: specifier => specifier === "apps" || specifier.startsWith("apps/"),
	},
	{
		label: "web path alias",
		matches: specifier => specifier === "@" || specifier.startsWith("@/"),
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
		else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) files.push(full)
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

function escapesPackage(file: string, specifier: string): boolean {
	if (!specifier.startsWith(".")) return false
	const resolved = path.resolve(path.dirname(file), specifier)
	const relative = path.relative(SRC, resolved)
	return relative.startsWith("..") || path.isAbsolute(relative)
}

describe("@repo/signing-ui dependency boundary", () => {
	it("does not import Better Auth, Next, the web app, or a path outside the package", () => {
		const violations: string[] = []
		for (const file of sourceFiles(SRC)) {
			if (file.endsWith("boundary.spec.ts")) continue
			const text = readFileSync(file, "utf8")
			for (const specifier of specifiersIn(text)) {
				const hit = FORBIDDEN.find(rule => rule.matches(specifier))
				if (hit)
					violations.push(
						`${path.relative(PACKAGE_ROOT, file)} imports ${hit.label} (${specifier})`
					)
				if (escapesPackage(file, specifier)) {
					violations.push(
						`${path.relative(PACKAGE_ROOT, file)} escapes the package via ${specifier}`
					)
				}
			}
		}
		expect(violations).toEqual([])
	})
})
