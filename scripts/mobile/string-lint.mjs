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
 * **Prose literals (PAL-131).** The two rules above only see a literal in the first position
 * of a `Text` or after a named display parameter, so English slipped through in validator
 * returns, switch arms, ternary branches, map and record values and helper-call arguments.
 * The `prose-literal` rule closes that by classifying the literal itself rather than its
 * position: it reads as copy when it is a capitalised word or has two or more words, and it
 * is not an argument of a call that never reaches a user (keys, patterns, formats, logs,
 * thrown errors). Data keys and wire values are lower-camel, snake_case or upper-case, so
 * they do not look like prose.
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

import { collectDartFiles as collectAllDartFiles } from "./design-token-gate.mjs"
import { MOBILE_DIR, readJson } from "./lib/gates.mjs"

export const STRING_BASELINE_PATH = join(MOBILE_DIR, "string_lint_baseline.json")

const BASELINE_HEADER = {
	$comment: [
		"LOC-1 / NFR-LOC-01 hard-coded-string baseline — see scripts/mobile/string-lint.mjs.",
		"",
		"Entries are files that held display strings before the gate could see them: Turbo Template",
		"screens that NAV-1 removes (risk R-12), and, since PAL-131, files the widened prose-literal",
		"rule found (data-layer labels, error text, a few developer messages). Keys are FILE.",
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
 * Calls whose string arguments never reach a user: widget keys, patterns and formats,
 * logging, and thrown errors (whose text is a developer message, not copy).
 */
const NON_DISPLAY_CALLEES = new Set([
	"Key",
	"ValueKey",
	"ObjectKey",
	"PageStorageKey",
	"GlobalKey",
	"RegExp",
	"DateFormat",
	"NumberFormat",
	"Uri",
	"parse",
	"tryParse",
	"debugPrint",
	"print",
	"log",
	"debug",
	"info",
	"warning",
	"severe",
	"Logger",
	"assert",
	"Exception",
	"StateError",
	"ArgumentError",
	"FormatException",
	"UnimplementedError",
	"UnsupportedError",
	"AssertionError",
	"Deprecated",
	"fromEnvironment",
	"hasFlag",
	"debugLabel",
	"Symbol",
	"Duration",
	// Substring tests against server or platform error text: they match copy, they are not it.
	"contains",
	"startsWith",
	"endsWith",
	"indexOf",
	"split",
	"replaceAll",
	"replaceFirst",
	"containsKey",
])

/** Named arguments whose value is an identifier or a developer label, not copy. */
const NON_DISPLAY_PARAMETERS = ["library", "fontFamily", "tag", "name", "package", "channel"]

/**
 * Literals that are protocol vocabulary or brand names. Explicit rather than clever: each
 * one is a thing a person would otherwise "translate" by mistake.
 */
const NON_COPY_LITERALS = /^(?:Authorization|Accept|Origin|Bearer(?: \$.*)?|Montserrat|Content-Type)$/

/**
 * Files whose strings are developer-facing by definition: the contrast pairs and the
 * screen-capture rationale matrix are reports for engineers, never rendered in the app.
 */
const DEVELOPER_ONLY_FILES = [
	"lib/core/theme/contrast.dart",
	"lib/core/security/screen_capture.dart",
	"lib/core/analytics/",
]

/**
 * Every string literal in `code`, with the ones nested in `${...}` interpolations listed
 * as literals of their own.
 *
 * A regex cannot do this: `'Quote accepted${ok ? ' and paid' : ''}.'` is one literal around
 * another, and the inner one is copy that a flat scan reads as the gap between two strings.
 */
export function tokenizeStrings(code) {
	const tokens = []
	const readBraces = (index, depth) => {
		// `index` is just past a `${`. Returns the index just past the matching `}`.
		let i = index
		let braces = 1
		while (i < code.length && braces > 0) {
			const c = code[i]
			if (c === "'" || c === '"') {
				i = readString(i, depth + 1)
				continue
			}
			if (c === "{") braces += 1
			else if (c === "}") braces -= 1
			i += 1
		}
		return i
	}
	const readString = (start, depth) => {
		const quote = code[start]
		const raw = start > 0 && code[start - 1] === "r"
		const triple = code.startsWith(quote.repeat(3), start)
		const open = triple ? 3 : 1
		let i = start + open
		while (i < code.length) {
			const c = code[i]
			if (!raw && c === "\\") {
				i += 2
				continue
			}
			if (!raw && c === "$" && code[i + 1] === "{") {
				i = readBraces(i + 2, depth)
				continue
			}
			if (triple ? code.startsWith(quote.repeat(3), i) : c === quote) break
			if (!triple && c === "\n") break
			i += 1
		}
		const end = i + open
		tokens.push({ start, end, value: code.slice(start + open, i), depth })
		return end
	}
	let i = 0
	while (i < code.length) {
		const c = code[i]
		if (c === "'" || c === '"') i = readString(i, 0)
		else i += 1
	}
	return tokens
}

/**
 * `source` with comments replaced by spaces, newlines kept, so offsets and line numbers
 * still match the original file. Unlike [stripComments] it knows a `//` inside a string is
 * not a comment, and it does not collapse the lines of a block comment.
 */
export function blankComments(source) {
	const out = source.split("")
	const skipString = start => {
		const quote = source[start]
		const raw = start > 0 && source[start - 1] === "r"
		const triple = source.startsWith(quote.repeat(3), start)
		let i = start + (triple ? 3 : 1)
		let braces = 0
		while (i < source.length) {
			const c = source[i]
			if (!raw && c === "\\") i += 2
			else if (!raw && c === "$" && source[i + 1] === "{") {
				braces += 1
				i += 2
			} else if (braces > 0 && c === "}") {
				braces -= 1
				i += 1
			} else if (braces > 0 && (c === "'" || c === '"')) i = skipString(i)
			else if (braces === 0 && (triple ? source.startsWith(quote.repeat(3), i) : c === quote))
				return i + (triple ? 3 : 1)
			else if (braces === 0 && !triple && c === "\n") return i
			else i += 1
		}
		return i
	}
	let i = 0
	while (i < source.length) {
		const c = source[i]
		if (c === "/" && source[i + 1] === "/") {
			while (i < source.length && source[i] !== "\n") out[i++] = " "
		} else if (c === "/" && source[i + 1] === "*") {
			const end = source.indexOf("*/", i + 2)
			const stop = end === -1 ? source.length : end + 2
			for (; i < stop; i += 1) if (source[i] !== "\n") out[i] = " "
		} else if (c === "'" || c === '"') i = skipString(i)
		else i += 1
	}
	return out.join("")
}

/**
 * The call a literal is an argument of, found by walking back to the unmatched `(`.
 * Null when it is not inside parentheses at all.
 */
function enclosingCallee(code, index) {
	let depth = 0
	for (let i = index - 1; i >= 0; i -= 1) {
		const c = code[i]
		if (c === ")" || c === "]" || c === "}") depth += 1
		else if (c === "(" || c === "[" || c === "{") {
			if (depth > 0) depth -= 1
			else if (c === "(") {
				const before = code.slice(Math.max(0, i - 40), i)
				const name = /([A-Za-z_]\w*)\s*$/.exec(before)
				return name ? name[1] : null
			} else return null
		}
	}
	return null
}

/**
 * Whether a literal reads as copy rather than as a key, a wire value or a format.
 *
 * Interpolations are removed first, as in [isDisplayText]. What is left is prose when it is
 * a capitalised word (`Client`, `Approving…`) or has two or more words (`and paid`). Lower-
 * camel keys, snake_case wire values, ALL-CAPS codes and date patterns (`MMM d`) have
 * neither shape.
 */
export function looksLikeProse(value) {
	const text = value
		.replace(/\$\{[^}]*\}/g, " ")
		.replace(/\$\w+/g, " ")
		.replace(/\\[nrtbfv0'"$\\]/g, " ")
		.trim()
	if (!/\p{L}/u.test(text)) return false
	// A path has a slash and no spaces; "Oath / Affirmation" is a label.
	if (/^\S*\/\S*$/.test(value.replace(/\$\{[^}]*\}|\$\w+/g, "x"))) return false
	if (/^[A-Z][a-z]+[.…!?:]*$/.test(text)) return true
	const words = text.split(/\s+/).filter(word => /\p{L}{2,}/u.test(word))
	if (words.length < 2) return false
	// Paths, URLs, identifiers with separators and date patterns are not sentences.
	if (/\\|https?:|\w\.\w|_/.test(text)) return false
	return words.some(word => /\p{Ll}{2,}/u.test(word))
}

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

/**
 * The string literals in `code` that read as copy (the `prose-literal` rule).
 *
 * `code` is source with comments removed or blanked. Exported so a codemod can find the
 * same literals the gate does, at offsets in the original text.
 */
export function proseLiteralTokens(code, flaggedStarts = new Set()) {
	const found = []
	for (const token of tokenizeStrings(code)) {
		if (flaggedStarts.has(token.start)) continue
		if (NON_COPY_LITERALS.test(token.value)) continue
		if (!looksLikeProse(token.value)) continue
		const named = /(\w+):\s*$/.exec(code.slice(Math.max(0, token.start - 40), token.start))
		if (named && NON_DISPLAY_PARAMETERS.includes(named[1])) continue
		const lineStart = code.lastIndexOf("\n", token.start) + 1
		if (DIRECTIVE_LINE.test(code.slice(lineStart, token.start))) continue
		const callee = enclosingCallee(code, token.start)
		if (callee && NON_DISPLAY_CALLEES.has(callee)) continue
		// A literal between a `throw` and the end of its statement is a developer message.
		if (/\bthrow\s+[\w.]*\(?\s*$/.test(code.slice(lineStart, token.start))) continue
		found.push(token)
	}
	return found
}

/**
 * Lines between `// l10n-exempt-start: <reason>` and `// l10n-exempt-end`.
 *
 * For literals that are data rather than copy, such as a list of wire values mirrored from
 * the web app, where the user-facing label is looked up separately. The reason is mandatory
 * so the exemption is reviewable, and the block is explicit so it cannot spread by accident.
 */
export function exemptLines(source) {
	const lines = new Set()
	let open = false
	source.split("\n").forEach((text, index) => {
		if (/\/\/\s*l10n-exempt-start:\s*\S/.test(text)) open = true
		else if (/\/\/\s*l10n-exempt-end/.test(text)) open = false
		else if (open) lines.add(index + 1)
	})
	return lines
}

/** Directive and declaration lines whose strings are paths, not copy. */
const DIRECTIVE_LINE = /^\s*(?:import|export|part|library|@)\b/

export function scan(files) {
	const violations = []
	for (const { path, source } of files) {
		const code = blankComments(source)
		const flaggedStarts = new Set()
		const exempt = exemptLines(source)
		// Generated mirrors of the Client's published copy are content, not UI code: they
		// are regenerated from the web sources and must never be retyped.
		const isContentFile = /^\s*\/\/ GENERATED FILE/.test(source)
		const isDeveloperOnly = DEVELOPER_ONLY_FILES.some(prefix => path.startsWith(prefix))
		for (const rule of RULES) {
			rule.pattern.lastIndex = 0
			let match
			while ((match = rule.pattern.exec(code)) !== null) {
				const value = match[rule.capture]
				if (!isDisplayText(value)) continue
				flaggedStarts.add(match.index + match[0].length - value.length - 2)
				violations.push({
					file: path,
					line: code.slice(0, match.index).split("\n").length,
					code: rule.code,
					snippet: value.length > 48 ? `${value.slice(0, 45)}…` : value,
					message: rule.message,
				})
			}
		}
		const blank = code
		for (const token of isContentFile || isDeveloperOnly
			? []
			: proseLiteralTokens(blank, flaggedStarts)) {
			const line = blank.slice(0, token.start).split("\n").length
			if (exempt.has(line)) continue
			const value = token.value
			violations.push({
				file: path,
				line,
				code: "prose-literal",
				snippet: value.length > 48 ? `${value.slice(0, 45)}…` : value,
				message:
					"hard-coded copy (validator return, switch arm, ternary branch, map or record " +
					"value, helper argument) — use context.l10n.<key> (NFR-LOC-01)",
			})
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
