#!/usr/bin/env node
/**
 * string-lint.mjs — NFR-LOC-01: no hard-coded display strings.
 *
 * Usage:
 *   node scripts/mobile/string-lint.mjs            verify against the committed baseline
 *   node scripts/mobile/string-lint.mjs --update   re-record the baseline after fixing issues
 *
 * NFR-LOC-01: "All user-facing strings MUST be externalised for translation; no hard-coded
 * display strings. The localisation architecture MUST be in place **before** the first
 * product screen is built, so that no screen is ever authored with embedded strings."
 * AC-N-05 makes it lint-enforced, alongside DES-12's colour rule — which is why this gate
 * is a sibling of `design-token-gate.mjs` and shares its shape.
 *
 * "Before the first screen" is the whole point of the ticket's placement at build-order
 * #2, and a rule that arrives before the code it governs is the rare case where a lint can
 * actually hold the line rather than document a backlog.
 *
 * **What counts as a display string.** A literal passed somewhere the user will read it:
 * the child of a `Text`, or a named argument from [DISPLAY_PARAMETERS] — the list is
 * explicit rather than heuristic, because a gate that guesses gets switched off. Strings
 * with no letters (`'·'`, `'%'`) are ignored: they are punctuation, not copy.
 *
 * **The baseline.** `apps/mobile/lib` still contains the Turbo Template screens that NAV-1
 * removes (risk R-12), and they are full of embedded strings. Failing the build on code
 * already scheduled for deletion would make this gate something people route around, so
 * their counts are recorded and may only shrink — the same ratchet the analyzer, coverage
 * and design gates use. The spine may never hold an allowance at all: see
 * `string-lint.test.mjs`.
 */
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import { collectDartFiles as collectAllDartFiles, stripComments } from "./design-token-gate.mjs"
import { MOBILE_DIR, readJson } from "./lib/gates.mjs"

export const STRING_BASELINE_PATH = join(MOBILE_DIR, "string_lint_baseline.json")

const BASELINE_HEADER = {
	$comment: [
		"LOC-1 / NFR-LOC-01 hard-coded-string baseline — see scripts/mobile/string-lint.mjs.",
		"",
		"Every entry is a Turbo Template screen that NAV-1 removes (risk R-12). Keys are FILE.",
		"The list may shrink freely (`--update`); it may not grow without deleting an entry first.",
		"",
		"The shared spine — lib/core/l10n, lib/core/theme, lib/shared/widgets — may never appear",
		"here. A component that defaults a display string is what LOC-1 exists to prevent.",
	],
}

/**
 * Directories that hold strings by definition.
 *
 * The catalogue is where the literals are *supposed* to live, and the generated
 * localisations are the compiled form of the same content.
 */
const CATALOGUE_DIRS = ["lib/core/l10n/"]

/**
 * Named arguments whose value the user reads.
 *
 * Deliberately not "every String argument": `routeName`, `fontFamily`, `channelKey` and
 * friends are identifiers, and flagging them would train people to ignore this gate.
 */
export const DISPLAY_PARAMETERS = [
	"label",
	"labelText",
	"title",
	"subtitle",
	"hintText",
	"helperText",
	"errorText",
	"semanticLabel",
	"semanticsLabel",
	"tooltip",
	"message",
	"description",
	"instruction",
	"stepLabel",
	"confirmLabel",
	"cancelLabel",
	"consequence",
	"disabledReason",
	"loadingLabel",
	"emptyConfirmReason",
]

const RULES = [
	{
		code: "text-literal",
		pattern: /\b(?:Text|SelectableText)\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1/g,
		capture: 2,
		message: "hard-coded Text — use context.l10n.<key> (NFR-LOC-01)",
	},
	{
		code: "display-parameter-literal",
		pattern: new RegExp(
			`\\b(?:${DISPLAY_PARAMETERS.join("|")}):\\s*(['"])((?:\\\\.|(?!\\1)[^\\\\])*)\\1`,
			"g"
		),
		capture: 2,
		message: "hard-coded display argument — use context.l10n.<key> (NFR-LOC-01)",
	},
]

/**
 * Whether a literal is display copy.
 *
 * A literal with no letter is punctuation or a symbol, not copy — and **interpolations do
 * not count as letters**. `'${l10n.chatTitle}. ${l10n.chatSubtitle}'` composes two
 * catalogue strings with a full stop between them; every letter in it comes from the
 * catalogue, and the only literal part is the separator. Flagging that would mean no
 * screen could ever build a semantic label out of two strings, which is a thing screens
 * legitimately need to do.
 *
 * `'Hello ${name}'` is still caught: "Hello" survives the strip.
 */
export function isDisplayText(value) {
	const withoutInterpolations = value
		.replace(/\$\{[^}]*\}/g, "")
		.replace(/\$\w+/g, "")
		// Escape sequences are layout, not copy. Found by ONB-1: a string that is nothing
		// but two catalogue messages joined by `\n\n` was flagged as hard-coded, because
		// the source of a newline contains the letter "n". A gate that fires on the
		// separator between two correctly-externalised messages teaches people that the
		// right thing looks wrong.
		.replace(/\\u\{[0-9a-fA-F]+\}/g, "")
		.replace(/\\x[0-9a-fA-F]{2}/g, "")
		.replace(/\\[nrtbfv0'"$\\]/g, "")
	return /\p{L}/u.test(withoutInterpolations)
}

/**
 * Authored Dart under `lib/`, excluding generated sources and the catalogue itself.
 *
 * `lib/core/theme/` **is** scanned: it is exempt from the colour rule, not from this one,
 * and a theme file that defaults a display string is the same defect anywhere else.
 */
export function collectDartFiles() {
	return collectAllDartFiles({ excludeDirs: CATALOGUE_DIRS })
}

export function scan(files) {
	const violations = []
	for (const { path, source } of files) {
		const code = stripComments(source)
		for (const rule of RULES) {
			rule.pattern.lastIndex = 0
			let match
			while ((match = rule.pattern.exec(code)) !== null) {
				const value = match[rule.capture]
				if (!isDisplayText(value)) continue
				violations.push({
					file: path,
					line: code.slice(0, match.index).split("\n").length,
					code: rule.code,
					snippet: value.length > 48 ? `${value.slice(0, 45)}…` : value,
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
		counts[violation.file] = (counts[violation.file] ?? 0) + 1
	}
	return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)))
}

export function evaluate({ files, baseline }) {
	const violations = scan(files)
	const current = tallyViolations(violations)
	const allowed = baseline.entries ?? {}

	const introduced = []
	const worsened = []
	for (const [file, count] of Object.entries(current)) {
		const permitted = allowed[file] ?? 0
		if (permitted === 0) introduced.push({ file, count, allowed: permitted })
		else if (count > permitted) worsened.push({ file, count, allowed: permitted })
	}
	const resolved = Object.entries(allowed)
		.filter(([file, count]) => (current[file] ?? 0) < count)
		.map(([file, count]) => ({ file, count: current[file] ?? 0, allowed: count }))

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
	const baseline = update ? { entries: {} } : readJson(STRING_BASELINE_PATH)
	const files = collectDartFiles()
	const result = evaluate({ files, baseline })

	if (update) {
		writeFileSync(
			STRING_BASELINE_PATH,
			`${JSON.stringify({ ...BASELINE_HEADER, entries: result.current }, null, "\t")}\n`
		)
		const total = Object.values(result.current).reduce((sum, count) => sum + count, 0)
		console.log(`✓ Baseline updated — ${total} pre-existing display string(s) recorded`)
		return
	}

	if (!result.clean) {
		console.error("\n✗ NFR-LOC-01 hard-coded-string gate failed\n")
		const offenders = new Set([
			...result.introduced.map(entry => entry.file),
			...result.worsened.map(entry => entry.file),
		])
		for (const violation of result.violations.filter(v => offenders.has(v.file))) {
			console.error(`    ✗ ${violation.file}:${violation.line}  "${violation.snippet}"`)
		}
		console.error(
			"\n  Move the string into apps/mobile/lib/core/l10n/arb/app_en.arb and read it\n" +
				"  through `context.l10n.<key>`, then regenerate:\n\n" +
				"    pnpm --filter @repo/mobile l10n:pseudo\n\n" +
				"  Only if the file is genuinely pre-existing template scaffolding:\n" +
				"    pnpm --filter @repo/mobile gate:strings:update\n"
		)
		process.exit(1)
	}

	const allowance = Object.values(baseline.entries ?? {}).reduce((sum, count) => sum + count, 0)
	console.log(
		`✓ NFR-LOC-01 — 0 new hard-coded display strings ` +
			`(${allowance} baselined in template code slated for removal)`
	)
	if (result.resolved.length > 0) {
		console.log(
			`\n  ${result.resolved.length} baselined file(s) shrank. Tighten the baseline:\n` +
				"    pnpm --filter @repo/mobile gate:strings:update\n"
		)
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
