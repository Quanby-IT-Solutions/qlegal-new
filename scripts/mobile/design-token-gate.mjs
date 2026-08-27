#!/usr/bin/env node
/**
 * design-token-gate.mjs — DES-12: colours and sizes exist only as named tokens.
 *
 * Usage:
 *   node scripts/mobile/design-token-gate.mjs            verify against the committed baseline
 *   node scripts/mobile/design-token-gate.mjs --update   re-record the baseline after fixing issues
 *
 * DES-12 requires colours to be "implemented as named design tokens, never as literal values
 * scattered through the code", and FND-1's Definition of Done requires the lint sweep to show
 * no raw hex. DES-17/DES-20/DES-23 make the same argument for type sizes and spacing: a scale
 * nobody is forced to use is a document, not a scale.
 *
 * Two rule classes, deliberately treated differently:
 *
 *   COLOUR — never baselinable. There is one approved palette (DES-12) and extending it needs
 *            written approval (DES-13), so a literal colour is always a defect. The repository
 *            had three at FND-1; all three were fixed rather than recorded.
 *
 *   SIZE   — baselinable per file. `apps/mobile` is still Turbo Template scaffolding that NAV-1
 *            removes (risk R-12), and those screens are full of literal paddings. Failing the
 *            build on code already scheduled for deletion would make the gate something people
 *            route around. So existing counts are recorded and may only shrink — the same
 *            ratchet the analyzer and coverage gates use.
 *
 * `lib/core/theme/` is exempt from both: it is where tokens are *defined*, and something has to
 * hold the actual values. A literal `0` is exempt everywhere — it is the absence of spacing, not
 * a spacing choice, and there is no token it could name.
 *
 * These are regular expressions over source text, not an analysis of the widget tree, so the
 * sweep is deliberately scoped to the constructors that account for essentially all literal
 * sizing in Flutter code. It is a ratchet against new literals, not a proof that none exist;
 * the FR-GEN-11 measurement check in `apps/mobile/test/support/target_measurement.dart` is what
 * proves the rendered result.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"
import { pathToFileURL } from "node:url"

import { MOBILE_DIR, readJson } from "./lib/gates.mjs"

export const DESIGN_BASELINE_PATH = join(MOBILE_DIR, "design_token_baseline.json")

const BASELINE_HEADER = {
	$comment: [
		"FND-1 / DES-12 design-token baseline — see scripts/mobile/design-token-gate.mjs.",
		"",
		"SIZE entries are literal paddings, radii and font sizes in Turbo Template scaffolding",
		"that NAV-1 removes (risk R-12). Keys are RULE|FILE. The list may shrink freely",
		"(`--update`); it may not grow without deleting an entry first.",
		"",
		"COLOUR entries are never permitted here: DES-12 admits no literal colour outside",
		"lib/core/theme/, and DES-13 forbids extending the palette without written approval.",
	],
}

/** Where tokens are defined, and therefore the only place literals are legal. */
const TOKEN_DIR = "lib/core/theme/"

/** Generated sources are not authored code and cannot be fixed in place. */
const GENERATED = /\.(g|freezed)\.dart$/

/**
 * `Colors.transparent` is the absence of a colour rather than a colour choice: it selects no
 * ink, so there is no token it could be expressed as and no contrast pairing it can create.
 */
const ALLOWED_MATERIAL_COLORS = new Set(["transparent"])

/**
 * Whether an argument list contains a numeric literal that is not zero.
 *
 * The negative lookbehind keeps `AppSpacing.xxs` and `Radius.circular` from registering as
 * numbers, and zero is exempt everywhere — it is the absence of spacing, not a spacing choice.
 */
export function hasNonZeroLiteral(args) {
	const numbers = args.match(/(?<![\w.])\d+(?:\.\d+)?/g)
	return (numbers ?? []).some(value => Number(value) !== 0)
}

const RULES = [
	{
		id: "COLOUR",
		code: "raw-hex",
		pattern: /\bColor(?:\.fromARGB|\.fromRGBO)?\s*\(\s*0x[0-9a-fA-F]+/g,
		message: "literal colour — use a token from lib/core/theme/app_colors.dart (DES-12)",
	},
	{
		id: "COLOUR",
		code: "material-palette",
		pattern: /\bColors\.([a-zA-Z][a-zA-Z0-9]*)/g,
		allow: match => ALLOWED_MATERIAL_COLORS.has(match[1]),
		message: "Material palette colour — use a design token or Theme.of(context) (DES-12)",
	},
	{
		id: "SIZE",
		code: "literal-font-size",
		pattern: /\bfontSize:\s*(?!0\b|0\.0\b)\d/g,
		message: "literal font size — use a role from AppTypeScale (DES-17, DES-20)",
	},
	{
		id: "SIZE",
		code: "literal-edge-insets",
		// The argument list is captured and inspected rather than matched positionally:
		// `EdgeInsets.all(16)` puts the literal immediately after the paren while
		// `EdgeInsets.only(top: 16)` puts it after a colon, and a single positional
		// pattern silently missed the first form.
		pattern: /\bEdgeInsets\.(?:all|only|symmetric|fromLTRB)\(([^)]*)\)/g,
		allow: match => !hasNonZeroLiteral(match[1]),
		message: "literal spacing — use AppSpacing (DES-23)",
	},
	{
		id: "SIZE",
		code: "literal-box-size",
		pattern: /\b(?:SizedBox|Container)\(\s*(?:width|height):\s*(?!0\b|0\.0\b)\d/g,
		message: "literal box size — use AppSpacing or AppSizing (DES-23, SF-10)",
	},
	{
		id: "SIZE",
		code: "literal-radius",
		pattern: /\b(?:BorderRadius|Radius)\.circular\(\s*(?!0\b|0\.0\b)\d/g,
		message: "literal corner radius — use AppRadius (DES-21)",
	},
]

/**
 * Every authored Dart file under `lib/`, excluding generated sources.
 *
 * `excludeDirs` is a parameter rather than a constant because the two lint gates exclude
 * different things: this one exempts `lib/core/theme/`, where colour and size literals are
 * *defined*, while LOC-1's string lint exempts `lib/core/l10n/`, where display strings are
 * defined — and each must still scan the other's directory.
 */
export function collectDartFiles({ root = join(MOBILE_DIR, "lib"), excludeDirs = [TOKEN_DIR] } = {}) {
	const files = []
	const walk = dir => {
		for (const entry of readdirSync(dir).sort()) {
			const full = join(dir, entry)
			if (statSync(full).isDirectory()) {
				walk(full)
				continue
			}
			if (!entry.endsWith(".dart") || GENERATED.test(entry)) continue
			const rel = relative(MOBILE_DIR, full).split("\\").join("/")
			if (excludeDirs.some(prefix => rel.startsWith(prefix))) continue
			files.push({ path: rel, source: readFileSync(full, "utf8") })
		}
	}
	walk(root)
	return files
}

/**
 * Strips line and block comments so a rule quoted in documentation is not reported as a
 * violation. Dart string literals are left alone: a colour inside a string is not a colour.
 */
export function stripComments(source) {
	return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1")
}

export function scan(files) {
	const violations = []
	for (const { path, source } of files) {
		const code = stripComments(source)
		for (const rule of RULES) {
			rule.pattern.lastIndex = 0
			let match
			while ((match = rule.pattern.exec(code)) !== null) {
				if (rule.allow?.(match)) continue
				const line = code.slice(0, match.index).split("\n").length
				violations.push({
					key: `${rule.id}|${path}`,
					id: rule.id,
					code: rule.code,
					file: path,
					line,
					snippet: match[0].trim(),
					message: rule.message,
				})
			}
		}
	}
	return violations
}

export function tallyViolations(violations) {
	const counts = {}
	for (const violation of violations) {
		counts[violation.key] = (counts[violation.key] ?? 0) + 1
	}
	return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)))
}

export function evaluate({ files, baseline }) {
	const violations = scan(files)
	const current = tallyViolations(violations)
	const allowed = baseline.entries ?? {}

	const colour = violations.filter(v => v.id === "COLOUR")
	const introduced = []
	const worsened = []
	for (const [key, count] of Object.entries(current)) {
		if (key.startsWith("COLOUR|")) continue // reported in full, never allowanced
		const permitted = allowed[key] ?? 0
		if (permitted === 0) introduced.push({ key, count, allowed: permitted })
		else if (count > permitted) worsened.push({ key, count, allowed: permitted })
	}
	const resolved = Object.entries(allowed)
		.filter(([key, count]) => (current[key] ?? 0) < count)
		.map(([key, count]) => ({ key, count: current[key] ?? 0, allowed: count }))

	return {
		violations,
		current,
		colour,
		introduced,
		worsened,
		resolved,
		clean: colour.length === 0 && introduced.length === 0 && worsened.length === 0,
	}
}

function describeSite(violation) {
	return `${violation.file}:${violation.line}  ${violation.snippet}  — ${violation.message}`
}

function main() {
	const update = process.argv.includes("--update")
	const baseline = update ? { entries: {} } : readJson(DESIGN_BASELINE_PATH)
	const files = collectDartFiles()
	const result = evaluate({ files, baseline })

	if (update) {
		if (result.colour.length > 0) {
			console.error("✗ Refusing to baseline colour literals — DES-12 permits none:\n")
			for (const violation of result.colour) console.error(`  ✗ ${describeSite(violation)}`)
			process.exit(1)
		}
		const entries = Object.fromEntries(
			Object.entries(result.current).filter(([key]) => !key.startsWith("COLOUR|"))
		)
		writeFileSync(
			DESIGN_BASELINE_PATH,
			`${JSON.stringify({ ...BASELINE_HEADER, entries }, null, "\t")}\n`
		)
		const total = Object.values(entries).reduce((sum, count) => sum + count, 0)
		console.log(`✓ Baseline updated — ${total} pre-existing size literal(s) recorded`)
		return
	}

	if (!result.clean) {
		console.error("\n✗ DES-12 design-token gate failed\n")
		if (result.colour.length > 0) {
			console.error("  Literal colours (never permitted outside lib/core/theme/):")
			for (const violation of result.colour) console.error(`    ✗ ${describeSite(violation)}`)
		}
		if (result.introduced.length > 0) {
			console.error("  Size literals in files with no allowance:")
			for (const entry of result.introduced) {
				console.error(`    ✗ ${entry.key}  (found ${entry.count}, baseline allows 0)`)
			}
		}
		if (result.worsened.length > 0) {
			console.error("  Files whose size-literal count grew:")
			for (const entry of result.worsened) {
				console.error(`    ✗ ${entry.key}  (found ${entry.count}, baseline allows ${entry.allowed})`)
			}
		}
		console.error(
			"\n  Replace the literal with a token from lib/core/theme/, or — only if it is\n" +
				"  genuinely pre-existing template scaffolding — re-record with:\n" +
				"    pnpm --filter @repo/mobile gate:design:update\n"
		)
		process.exit(1)
	}

	const allowance = Object.values(baseline.entries ?? {}).reduce((sum, count) => sum + count, 0)
	console.log(
		`✓ DES-12 — 0 literal colours, 0 new size literals ` +
			`(${allowance} baselined literal(s) remain in template code)`
	)
	if (result.resolved.length > 0) {
		console.log(
			`\n  ${result.resolved.length} baselined entr(y/ies) shrank. Tighten the baseline:\n` +
				"    pnpm --filter @repo/mobile gate:design:update\n"
		)
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
