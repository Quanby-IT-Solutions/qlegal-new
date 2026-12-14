import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import { brand } from "@/core/brand/brand"
import { BRAND_ASSETS, brandAssets } from "@/core/brand/brand-assets"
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

/**
 * Files allowed to name a brand outright, each for a reason that is not an oversight.
 *
 * The support desks are one set of people answering both front doors, so their contacts
 * keep the QLegal name everywhere — branding them per door would give one desk two names.
 */
/*
 * The CTC letterhead (RON-140) is the fixed NotarioPH / Quanby Legal header every CTC PDF
 * carries on both doors, so the screen preview must match it rather than follow the brand.
 *
 * The DFA, PRC, and JuanNotaryo pages are partner QR microsites, not the product's two
 * front doors. DFA and PRC name the government bodies those sites are for. Their partner
 * credit is specified to say NotarioPH (JuanNotaryo also says JuanPay) and the operator
 * Quanby Legal. That lockup is the channel brand, not `brand.name`, which would rename it
 * on the QLegal door. The shared chrome, metadata, and the NotarioPH logo alt live here.
 */
const EXEMPT_FILES = [
	"features/messages/lib/support-peer-display.ts",
	"features/legal-templates/lib/ctc-letterhead.ts",
	"app/(public)/dfa/page.tsx",
	"app/(public)/juannotaryo/page.tsx",
	"app/(public)/prc/page.tsx",
	"features/dfa/lib/dfa-brand.ts",
	"features/juannotaryo/components/channel-site.tsx",
	"features/juannotaryo/components/juannotaryo-brand.tsx",
	"features/prc/lib/prc-brand.ts",
]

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
		// "Welcome to Notario.PH by QLegal" introduces it; "Your Notario.PH login code" is the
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
			...faqs.flatMap(f => [f.question, ...f.blocks.flatMap(b => ("text" in b ? [b.text] : []))]),
		]

		expect(copy.filter(text => /\{brand\.|\$\{|\\`/.test(text))).toEqual([])
	})

	it("draws itself with its own artwork", () => {
		// The copy sweep gave both doors their own name while the images stayed NotarioPH's,
		// so the QLegal build said "Quanby Legal" under the white label's lockup. Every slot
		// has to differ: a shared path means one brand is wearing the other's.
		const notarioph = BRAND_ASSETS.notarioph
		const qlegal = BRAND_ASSETS.qlegal
		const shared = Object.keys(notarioph).filter(
			key =>
				typeof notarioph[key as keyof typeof notarioph] === "string" &&
				notarioph[key as keyof typeof notarioph] === qlegal[key as keyof typeof qlegal]
		)

		expect(shared).toEqual([])
		expect(brandAssets).toBe(BRAND_ASSETS[brand.id])
	})

	it("leaves no brand's artwork hard-coded in source", () => {
		// Sixteen call sites each named a PNG directly, which is why nobody noticed the
		// favicon, the sidebar, the sign-in page and every exported PDF were all the white
		// label's. The asset map is the one place a path belongs.
		const offenders: string[] = []
		for (const path of SEARCHED.flatMap(d => sourceFiles(join(ROOT, d)))) {
			if (path.endsWith(join("core", "brand", "brand-assets.ts"))) continue
			const source = readFileSync(path, "utf8")
			for (const [index, line] of source.split("\n").entries()) {
				if (isComment(line)) continue
				// A path in a string, not a `startsWith` guard against one.
				if (/["'`]\/(notarioph|qlegal)[\w-]*\.(png|svg|ico|jpg)/i.test(line)) {
					offenders.push(`${path.slice(ROOT.length + 1)}:${index + 1}: ${line.trim().slice(0, 80)}`)
				}
			}
		}

		expect(offenders).toEqual([])
	})

	it("leaves no brand hard-coded in source", () => {
		// The one that matters: this is what stopped the two doors being two branches.
		const offenders: string[] = []
		for (const path of SEARCHED.flatMap(d => sourceFiles(join(ROOT, d)))) {
			// EXEMPT_FILES is written with "/"; on Windows the path comes back with "\\".
			const relative = path.slice(ROOT.length + 1).replaceAll("\\", "/")
			if (EXEMPT_FILES.includes(relative)) continue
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
