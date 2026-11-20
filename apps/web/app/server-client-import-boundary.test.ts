import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { describe, expect, it } from "vitest"

const appDir = resolve(import.meta.dirname)
const webDir = resolve(appDir, "..")

function routeFiles(dir: string): string[] {
	return readdirSync(dir).flatMap(name => {
		const path = join(dir, name)
		if (statSync(path).isDirectory()) return routeFiles(path)
		return /^(page|layout)\.tsx$/.test(name) ? [path] : []
	})
}

function isClientModule(source: string): boolean {
	const code = source.replace(/^(\s*(\/\/[^\n]*|\/\*[\s\S]*?\*\/))*\s*/, "")
	return /^["']use client["']/.test(code)
}

function resolveImport(from: string, specifier: string): string | null {
	let base: string
	if (specifier.startsWith("@/")) base = join(webDir, specifier.slice(2))
	else if (specifier.startsWith(".")) base = resolve(dirname(from), specifier)
	else return null
	for (const candidate of [
		`${base}.tsx`,
		`${base}.ts`,
		join(base, "index.tsx"),
		join(base, "index.ts"),
	]) {
		if (existsSync(candidate)) return candidate
	}
	return null
}

/** Value names a server page/layout imports that a "use client" module can only hand back as a reference. */
function clientValueImports(file: string): string[] {
	const source = readFileSync(file, "utf8")
	if (isClientModule(source)) return []
	const found: string[] = []
	for (const match of source.matchAll(
		/^import\s+(?!type\b)([^;]*?)\s+from\s+["']([^"']+)["']/gms
	)) {
		const [, clause = "", specifier = ""] = match
		const named = clause.match(/\{([\s\S]*)\}/)?.[1]
		if (!named) continue
		const target = resolveImport(file, specifier)
		if (!target || !isClientModule(readFileSync(target, "utf8"))) continue
		for (const raw of named.split(",")) {
			const part = raw.trim()
			if (!part || part.startsWith("type ")) continue
			const local = part.split(/\s+as\s+/).pop() ?? part
			// Components (PascalCase, e.g. FAQ) render fine across the boundary; functions
			// (camelCase) and SCREAMING_SNAKE constants come back as client references.
			if (/^[a-z_$]/.test(local) || /^[A-Z0-9]+_[A-Z0-9_]*$/.test(local)) {
				found.push(`${relative(webDir, file)}: ${local}`)
			}
		}
	}
	return found
}

describe('server page/layout imports from "use client" modules', () => {
	it("imports only components, never functions or constants (React #441 in production)", () => {
		expect(routeFiles(appDir).flatMap(clientValueImports)).toEqual([])
	})
})
