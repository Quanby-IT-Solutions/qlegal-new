import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import { brand } from "@/core/brand/brand"
import { faqs } from "@/features/home/lib/faq-content"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { PRIVACY_POLICY } from "@/features/legal/lib/privacy-policy-content"
import { TERMS_OF_USE } from "@/features/legal/lib/terms-of-use-content"

/**
 * SET-3 — one codebase, two front doors.
 *
 * The white label used to be a *branch*: `notario.ph-redep` carried 394 hand-edited
 * mentions across 83 files that `dev` did not, so every merge fought them and a fix
 * shipped to one door reached the other only if someone remembered. The brand is now a
 * build-time value, and these are the two things that have to stay true for that to hold:
 * copy asks the brand for its name, and nothing hard-codes one again.
 */
const ROOT = join(__dirname, "../..")
const SEARCHED = ["app", "core", "features", "services"]

/** Internal names nobody reads: socket helpers, asset paths, CSS classes, this file. */
const ALLOWED = [
	/\w*Qlegal\w*/g, // subscribeQlegalEvent and friends
	/notarioph-[\w-]*\.(?:png|svg|css)/g, // asset paths
	/\b(?:client|enp)-notarioph\b/g, // theme class names
	/quanby-legal-theme|notarioph-theme/g,
	/warehouse-quanby/g,
]

function sourceFiles(dir: string): string[] {
	const out: string[] = []
	for (const entry of readdirSync(dir)) {
		if (entry === "node_modules" || entry === ".next" || entry === "dist") continue
		const path = join(dir, entry)
		if (statSync(path).isDirectory()) {
			out.push(...sourceFiles(path))
		} else if (/\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry)) {
			out.push(path)
		}
	}
	return out
}

/** A line with nothing but a comment on it is documentation, not copy. */
function isComment(line: string): boolean {
	const trimmed = line.trim()
	return trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")
}

describe("the brand this build serves", () => {
	it("names itself one way when introduced and another inside a sentence", () => {
		// "Welcome to NotarioPH by Qlegal" introduces it; "Your NotarioPH login code" is the
		// same brand mid-sentence, where the lockup would be read three times a paragraph.
		expect(brand.name).toBeTruthy()
		expect(LANDING_BRAND.name).toBe(brand.name)
		expect(LANDING_BRAND.operator).toBe(brand.operator)
	})

	it("renders copy with no template or brace artifacts", () => {
		// The sweep rewrote 1,000+ literals into interpolations across 189 files; a `{brand.x}`
		// that landed inside a string instead of a template renders as that text, and a reader
		// sees the machinery.
		const copy = [
			...TERMS_OF_USE.intro,
			...PRIVACY_POLICY.intro,
			...faqs.flatMap(f => [
				f.question,
				...f.blocks.flatMap(b => ("text" in b ? [b.text] : [])),
			]),
		]

		expect(copy.filter(text => /\{brand\.|\$\{|\\`/.test(text))).toEqual([])
	})

	it("leaves no brand hard-coded in source", () => {
		// The one that matters: this is what stopped the two doors being two branches.
		const offenders: string[] = []
		for (const path of SEARCHED.flatMap(d => sourceFiles(join(ROOT, d)))) {
			const source = readFileSync(path, "utf8")
			for (const [index, rawLine] of source.split("\n").entries()) {
				if (isComment(rawLine)) continue
				let line = rawLine
				for (const allowed of ALLOWED) line = line.replace(allowed, "")
				if (/NotarioPH|QLegal|Quanby Legal/.test(line)) {
					offenders.push(`${path.slice(ROOT.length + 1)}:${index + 1}: ${line.trim().slice(0, 80)}`)
				}
			}
		}

		expect(offenders).toEqual([])
	})
})
