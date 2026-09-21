#!/usr/bin/env node
/**
 * a11y-lint.mjs — SF-30 / FR-GEN-08 / DES-11: the assistive baseline, at source level.
 *
 * Usage:
 *   node scripts/mobile/a11y-lint.mjs            verify against the committed baseline
 *   node scripts/mobile/a11y-lint.mjs --update   re-record the baseline after fixing issues
 *
 * FND-3's headline is "defaults and lint rules **before** any screen can ship unlabelled
 * controls". There are two layers, and this is the second:
 *
 *   1. **The rendered check.** `SnapshotHarness.verify` runs Flutter's labelling, focus
 *      order and target guidelines on every screen, unconditionally. It is the stronger
 *      of the two — it sees what the user's screen reader sees.
 *   2. **This.** It catches what a rendered check cannot: a widget on a code path no test
 *      renders. A screen ticket writes an error state, an empty state and a loading state;
 *      it usually snapshots one of them.
 *
 * Neither replaces the other, and the layering is the point. A source lint that duplicated
 * the rendered check would be noise; one that only catches unrendered paths is exactly the
 * gap the rendered check leaves.
 *
 * **What is flagged, and why each is a real defect rather than a style preference:**
 *
 *   * `Image` with neither `semanticLabel` nor `excludeFromSemantics` — DES-11 requires
 *     imagery to be *classified*, and an unclassified image is announced as "image" with
 *     no idea whether that is noise or lost information.
 *   * `IconButton` without `tooltip` — the tooltip *is* the accessible label for an
 *     `IconButton`; without it a screen reader announces "button" and nothing else. This
 *     is SF-30's "no 'button, button' elements" clause, literally.
 *   * `GestureDetector`/`InkWell` with `onTap` and no `Semantics` in the same file — a
 *     tappable region with no role and no label. The file-level scope is deliberate: a
 *     wrapper two files away is a real pattern, and flagging it would make the rule noise.
 *   * `SemanticsService.announce` — deprecated and view-unaware. `QSemantics.announce`
 *     exists so announcements go through one place that FND-3 can reason about.
 */
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import { collectDartFiles as collectAllDartFiles, stripComments } from "./design-token-gate.mjs"
import { MOBILE_DIR, readJson } from "./lib/gates.mjs"

export const A11Y_BASELINE_PATH = join(MOBILE_DIR, "a11y_lint_baseline.json")

const BASELINE_HEADER = {
	$comment: [
		"FND-3 / SF-30 accessibility baseline — see scripts/mobile/a11y-lint.mjs.",
		"",
		"Every entry is Turbo Template scaffolding that NAV-1 removes (risk R-12). Keys are",
		"RULE|FILE. The list may shrink freely (`--update`); it may not grow without deleting",
		"an entry first.",
		"",
		"The shared spine — lib/core, lib/shared/widgets — may never appear here.",
	],
}

/**
 * `lib/core/a11y/` defines the primitives the rules point at, so it is exempt from them —
 * the same exemption the token directory has from the colour rule and the catalogue has
 * from the string rule.
 */
const EXEMPT_DIRS = ["lib/core/a11y/"]

export const RULES = [
	{
		code: "unclassified-image",
		// An `Image` constructor call. The **whole** argument list is needed, so the
		// opening paren is matched here and `argumentsOf` walks to its partner.
		//
		// A non-greedy `\(([^;]*?)\)` was used first and stopped at the first `)` it saw,
		// which for `Image.file(File(path), excludeFromSemantics: true)` is the one closing
		// `File(path)` — so a correctly classified image was reported as unclassified and
		// there was no way to satisfy the rule. DOC-1 found it.
		pattern: /\bImage(?:\.asset|\.network|\.file|\.memory)?\(/g,
		allow: (match, code) => {
			const args = argumentsOf(code, match.index + match[0].length - 1)
			return /semanticLabel\s*:/.test(args) || /excludeFromSemantics\s*:/.test(args)
		},
		message:
			"image is neither described nor marked decorative — classify it (DES-11, SF-30)",
	},
	{
		code: "untooltipped-icon-button",
		// Paren-aware, for the reason the image rule above is: a non-greedy match stops at
		// the first `)`, which for `IconButton(onPressed: () => f(x), tooltip: ...)` is the
		// one closing `f(x)` — so a tooltipped button reported as untooltipped, with no way
		// to satisfy the rule. REQ-1 found the second instance of the same bug.
		pattern: /\bIconButton(?:\.filled|\.filledTonal|\.outlined)?\(/g,
		allow: (match, code) =>
			/tooltip\s*:/.test(argumentsOf(code, match.index + match[0].length - 1)),
		message:
			"IconButton without a tooltip announces only \"button\" (SF-30, FR-GEN-08)",
	},
	{
		code: "deprecated-announce",
		pattern: /\bSemanticsService\.announce\b/g,
		message: "use QSemantics.announce — one place, and not deprecated (FR-GEN-08)",
	},
]

/**
 * A tappable region with no semantics anywhere in its file.
 *
 * Handled separately from [RULES] because it is a property of the file rather than of a
 * single match: a `GestureDetector` wrapped by a `Semantics` five lines above is correct,
 * and a regex around one call site cannot see that.
 */
export function findUnlabelledTapRegions(path, code) {
	const tappable = /\b(?:GestureDetector|InkWell)\(/g
	const hits = [...code.matchAll(tappable)].filter(match => {
		// Only regions that actually take a tap. A `GestureDetector` used for a drag —
		// the signature pad — is not a control a screen reader activates.
		const window = code.slice(match.index, match.index + 400)
		return /\bonTap\s*:/.test(window)
	})
	if (hits.length === 0) return []
	if (/\bSemantics\(/.test(code) || /\bMergeSemantics\(/.test(code)) return []

	return hits.map(match => ({
		file: path,
		line: code.slice(0, match.index).split("\n").length,
		code: "unlabelled-tap-region",
		snippet: match[0],
		message:
			"tappable region with no Semantics in this file — give it a role and a label (SF-30)",
	}))
}

export function collectDartFiles() {
	return collectAllDartFiles({ excludeDirs: EXEMPT_DIRS })
}

/**
 * The text between the paren at `open` and its partner.
 *
 * Nested calls, lists and lambdas all balance, so counting is enough — a Dart argument
 * list cannot contain an unbalanced paren outside a string, and a paren inside a string
 * would only ever make this *over*-report, which fails safe.
 */
export function argumentsOf(code, open) {
	let depth = 0
	for (let i = open; i < code.length; i += 1) {
		if (code[i] === "(") depth += 1
		else if (code[i] === ")") {
			depth -= 1
			if (depth === 0) return code.slice(open + 1, i)
		}
	}
	return code.slice(open + 1)
}

export function scan(files) {
	const violations = []
	for (const { path, source } of files) {
		const code = stripComments(source)

		for (const rule of RULES) {
			rule.pattern.lastIndex = 0
			let match
			while ((match = rule.pattern.exec(code)) !== null) {
				if (rule.allow?.(match, code)) continue
				violations.push({
					file: path,
					line: code.slice(0, match.index).split("\n").length,
					code: rule.code,
					snippet: match[0].slice(0, 40).replace(/\s+/g, " "),
					message: rule.message,
				})
			}
		}

		violations.push(...findUnlabelledTapRegions(path, code))
	}
	return violations
}

export function tallyViolations(violations) {
	const counts = {}
	for (const violation of violations) {
		const key = `${violation.code}|${violation.file}`
		counts[key] = (counts[key] ?? 0) + 1
	}
	return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)))
}

export function evaluate({ files, baseline }) {
	const violations = scan(files)
	const current = tallyViolations(violations)
	const allowed = baseline.entries ?? {}

	const introduced = []
	const worsened = []
	for (const [key, count] of Object.entries(current)) {
		const permitted = allowed[key] ?? 0
		if (permitted === 0) introduced.push({ key, count })
		else if (count > permitted) worsened.push({ key, count, allowed: permitted })
	}
	const resolved = Object.entries(allowed)
		.filter(([key, count]) => (current[key] ?? 0) < count)
		.map(([key, count]) => ({ key, count: current[key] ?? 0, allowed: count }))

	return {
		violations,
		current,
		introduced,
		worsened,
		resolved,
		clean: introduced.length === 0 && worsened.length === 0,
	}
}

function main() {
	const update = process.argv.includes("--update")
	const baseline = update ? { entries: {} } : readJson(A11Y_BASELINE_PATH)
	const result = evaluate({ files: collectDartFiles(), baseline })

	if (update) {
		writeFileSync(
			A11Y_BASELINE_PATH,
			`${JSON.stringify({ ...BASELINE_HEADER, entries: result.current }, null, "\t")}\n`
		)
		const total = Object.values(result.current).reduce((sum, count) => sum + count, 0)
		console.log(`✓ Baseline updated — ${total} pre-existing issue(s) recorded`)
		return
	}

	if (!result.clean) {
		console.error("\n✗ SF-30 accessibility gate failed\n")
		const offenders = new Set([
			...result.introduced.map(entry => entry.key),
			...result.worsened.map(entry => entry.key),
		])
		for (const violation of result.violations) {
			if (!offenders.has(`${violation.code}|${violation.file}`)) continue
			console.error(
				`    ✗ ${violation.file}:${violation.line}  ${violation.snippet}\n` +
					`      ${violation.message}`
			)
		}
		console.error(
			"\n  Only if the file is genuinely pre-existing template scaffolding:\n" +
				"    pnpm --filter @repo/mobile gate:a11y:update\n"
		)
		process.exit(1)
	}

	const allowance = Object.values(baseline.entries ?? {}).reduce((sum, count) => sum + count, 0)
	console.log(
		`✓ SF-30 — 0 new unlabelled controls or unclassified images ` +
			`(${allowance} baselined in template code slated for removal)`
	)
	if (result.resolved.length > 0) {
		console.log(
			`\n  ${result.resolved.length} baselined entr(y/ies) shrank. Tighten the baseline:\n` +
				"    pnpm --filter @repo/mobile gate:a11y:update\n"
		)
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
