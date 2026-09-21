#!/usr/bin/env node
/**
 * pseudo-localise.mjs — SF-16 / AC-A-13: generate the pseudo-locale catalogue.
 *
 * Usage:
 *   node scripts/mobile/pseudo-localise.mjs           regenerate app_en_XA.arb
 *   node scripts/mobile/pseudo-localise.mjs --check   fail if it is out of date
 *
 * SF-16 requires the content architecture to "accommodate English, Filipino and
 * mixed-register strings without truncation or layout breakage", verified by a
 * "pseudo-localisation test with longest-string sampling on every screen, run at 200% font
 * scale" (AC-A-13). Two things have to exist for that: strings that are plausibly as long
 * as the longest real translation, and a locale the app can actually be put into.
 *
 * This produces both. It reads the English catalogue and writes `app_en_XA.arb` — a real
 * ARB file that `flutter gen-l10n` compiles into a real locale, so the pseudo-locale
 * travels the exact code path a shipped translation would. Nothing is special-cased at
 * runtime, which is the point: a rig that bypasses the production path proves the rig.
 *
 * `en-XA` follows the CLDR pseudo-locale convention (`XA` is a user-assigned ISO-3166
 * code, so it can never collide with a real country).
 *
 * Three transformations, each earning its place:
 *
 *   1. **Accents** — `Verify` → `Ṽéřîƒÿ`. Makes an un-translated string obvious on sight,
 *      and exercises the diacritic-bearing glyphs Filipino uses (ñ, é) against the type
 *      scale's line heights. Restricted to glyphs the shipped font actually has — see
 *      [ACCENTS].
 *   2. **Expansion to +40%** — the working allowance for English → Filipino. Filipino
 *      renders longer than English far more often than shorter ("Verify your identity" →
 *      "Patunayan ang inyong pagkakakilanlan"), and a layout that only fits English is a
 *      layout that breaks on translation day.
 *   3. **Guillemets** — `«…»` around every string. Truncation at either end becomes visible
 *      rather than inferred: a missing one *is* the defect. Guillemets rather than the
 *      more conventional `⟦…⟧` because Roboto has no glyph for those, and a reviewer
 *      looking at the captured evidence would be reading a page of tofu boxes wondering
 *      which were the defect.
 *
 * Placeholders and ICU syntax pass through untouched. A pseudo-localiser that mangles
 * `{email}` produces a runtime failure that looks like a layout finding.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import { MOBILE_DIR } from "./lib/gates.mjs"

export const ARB_DIR = join(MOBILE_DIR, "lib", "core", "l10n", "arb")
export const TEMPLATE_ARB = join(ARB_DIR, "app_en.arb")
export const PSEUDO_ARB = join(ARB_DIR, "app_en_XA.arb")

/** The expansion target. 1.4 = +40%, the working English → Filipino allowance. */
export const EXPANSION = 1.4

/**
 * Accent map, restricted to Latin-1 Supplement and Latin Extended-A.
 *
 * Every replacement below is a glyph Roboto actually has. The first draft reached into
 * IPA Extensions and Latin Extended Additional for `ɱ`, `ṽ` and friends, and the captured
 * evidence came back speckled with tofu boxes — which a reviewer cannot distinguish from
 * a rendering defect, and which is the opposite of what a legibility check is for.
 *
 * Letters with no safe accented form (b, f, m, p, q, v, x) are left alone. Losing seven
 * of twenty-six costs nothing: the point is that an untranslated string is obvious at a
 * glance, and nineteen accented letters plus the guillemets carry that easily.
 */
const ACCENTS = {
	a: "á", c: "ç", d: "ð", e: "é", g: "ğ", h: "ĥ", i: "î", j: "ĵ", k: "ķ", l: "ļ",
	n: "ñ", o: "ô", r: "ř", s: "š", t: "ţ", u: "û", w: "ŵ", y: "ÿ", z: "ž",
	A: "Á", C: "Ç", D: "Ð", E: "É", G: "Ğ", H: "Ĥ", I: "Î", J: "Ĵ", K: "Ķ", L: "Ļ",
	N: "Ñ", O: "Ô", R: "Ř", S: "Š", T: "Ţ", U: "Û", W: "Ŵ", Y: "Ÿ", Z: "Ž",
}

/** Padding syllables, chosen to look like plausible Filipino rather than noise. */
const PADDING = ["ng", "ang", "mga", "sa", "ay", "at", "ito", "para"]

/**
 * The stretch of a message that may be transformed.
 *
 * ICU placeholders (`{email}`) and the plural/select syntax around them are structural,
 * not display text. Mangling them turns a layout test into a crash.
 */
export function splitOnPlaceholders(message) {
	return message.split(/(\{[^{}]*\})/g)
}

/** ICU selectors that introduce a sub-message body rather than an argument. */
const SELECTOR = /(?:=\d+|zero|one|two|few|many|other)\s*$/

/**
 * Splits a message into `{text, structure}` runs, ICU-aware.
 *
 * `splitOnPlaceholders` above handles a flat `{name}` and nothing else — its own comment
 * claimed it handled "the plural/select syntax around them", and it did not: DOC-1's first
 * plural produced `ICU Lexing Error: Unexpected character` because the accenting reached
 * the `plural,` keyword and the `=0` selectors.
 *
 * The distinction ICU actually draws: a `{` **immediately preceded by a selector** opens a
 * sub-message *body*, whose contents are display text and may nest further arguments. Any
 * other `{` opens an *argument*, whose contents are structural — a name, a type, and for
 * plural/select the selectors themselves.
 *
 * Returns a flat list of `[isText, run]` so the caller can transform text and copy
 * structure verbatim, without needing to understand the nesting.
 */
export function icuRuns(message) {
	const runs = []
	let text = ""

	const flushText = () => {
		if (text !== "") runs.push([true, text])
		text = ""
	}

	let index = 0
	while (index < message.length) {
		const character = message[index]

		if (character !== "{") {
			text += character
			index += 1
			continue
		}

		// A body opens when the text just written ends with a selector — `other{`, `=1{`.
		// The selector itself is structure, so it moves out of the text run.
		const selector = SELECTOR.exec(text)
		if (selector) {
			const structural = text.slice(selector.index)
			text = text.slice(0, selector.index)
			flushText()
			runs.push([false, `${structural}{`])
			index += 1
			continue
		}

		// Otherwise this is an argument. Copy it whole, but recurse into it: a plural's
		// bodies live inside it and *are* display text.
		const end = matchingBrace(message, index)
		if (end === -1) {
			// Unbalanced. The remainder is copied **verbatim, as structure** rather than
			// guessed at: a malformed message is a catalogue bug, and accenting it would
			// hide which one by making the broken part look like ordinary pseudo text.
			flushText()
			runs.push([false, message.slice(index)])
			break
		}
		const inner = message.slice(index + 1, end)
		flushText()
		const header = /^\s*\w+\s*,\s*(?:plural|select|selectordinal)\s*,/.exec(inner)
		if (header) {
			// The header names the argument and its type. Structure, not display text —
			// accenting `plural` is what produced the lexing error this replaced.
			runs.push([false, `{${header[0]}`])
			runs.push(...icuRuns(inner.slice(header[0].length)))
			runs.push([false, "}"])
		} else {
			runs.push([false, message.slice(index, end + 1)])
		}
		index = end + 1
	}

	flushText()

	// A closing brace that belonged to a body opened above arrives here as text.
	return runs.map(([isText, run]) =>
		isText && run.trim() === "}" ? [false, run] : [isText, run]
	)
}

function matchingBrace(message, open) {
	let depth = 0
	for (let i = open; i < message.length; i += 1) {
		if (message[i] === "{") depth += 1
		else if (message[i] === "}") {
			depth -= 1
			if (depth === 0) return i
		}
	}
	return -1
}

export function accent(text) {
	return [...text].map(character => ACCENTS[character] ?? character).join("")
}

/**
 * Pads `text` until it is at least `EXPANSION` times its original length.
 *
 * Padding is appended as whole words so the result still wraps at word boundaries — a
 * single unbreakable run would test the wrong thing, since no real translation is one
 * 40-character word.
 */
export function expand(text, target) {
	if (text.trim() === "") return text
	let out = text
	let index = 0
	while (out.length < target) {
		out += ` ${PADDING[index % PADDING.length]}`
		index += 1
	}
	return out
}

/** Transforms one message: accent, expand to +40%, bracket. Placeholders survive. */
export function pseudoLocalise(message) {
	const runs = icuRuns(message)
	const displayLength = runs
		.filter(([isText]) => isText)
		.map(([, run]) => run)
		.join("").length

	// A message that is nothing but a placeholder — `supportCallNumber` is `{number}` —
	// has no display text to lengthen or accent, so it is returned as it is. Bracketing
	// it would put brackets into the rendered phone number.
	if (displayLength === 0) return message

	const accented = runs
		.map(([isText, run]) => (isText ? accent(run) : run))
		.join("")

	// Padding is appended at the end rather than woven into the first text run, so a
	// message like "Step {current} of {total}" still expands. Trailing particles are
	// also where Filipino tends to put its extra length.
	const target = Math.ceil(displayLength * EXPANSION)
	const padded = expand(accented, accented.length + (target - displayLength))

	return `«${padded}»`
}

/** Builds the pseudo catalogue from the template's contents. */
export function buildPseudoArb(template) {
	const out = {
		"@@locale": "en_XA",
		"@@x-generated":
			"GENERATED by scripts/mobile/pseudo-localise.mjs — do not edit. " +
			"Regenerate with `pnpm --filter @repo/mobile l10n:pseudo`. " +
			"This is the SF-16 / AC-A-13 longest-string sample, not a translation, and it is " +
			"never selectable by a user (see AppLocale.selectable).",
	}
	for (const [key, value] of Object.entries(template)) {
		if (key.startsWith("@")) continue
		out[key] = pseudoLocalise(value)
	}
	return out
}

export function render(arb) {
	return `${JSON.stringify(arb, null, 2)}\n`
}

function main() {
	const template = JSON.parse(readFileSync(TEMPLATE_ARB, "utf8"))
	const expected = render(buildPseudoArb(template))

	if (process.argv.includes("--check")) {
		let actual = ""
		try {
			actual = readFileSync(PSEUDO_ARB, "utf8")
		} catch {
			console.error("\n✗ SF-16 pseudo-locale missing — generate it:\n")
			console.error("    pnpm --filter @repo/mobile l10n:pseudo\n")
			process.exit(1)
		}
		if (actual !== expected) {
			console.error("\n✗ SF-16 pseudo-locale is out of date with app_en.arb\n")
			console.error(
				"  A string was added or changed without regenerating the longest-string\n" +
					"  sample, so AC-A-13 would be verified against stale content. Fix with:\n\n" +
					"    pnpm --filter @repo/mobile l10n:pseudo\n"
			)
			process.exit(1)
		}
		const count = Object.keys(template).filter(key => !key.startsWith("@")).length
		console.log(`✓ SF-16 — pseudo-locale current (${count} message(s) at +${Math.round((EXPANSION - 1) * 100)}%)`)
		return
	}

	writeFileSync(PSEUDO_ARB, expected)
	const count = Object.keys(template).filter(key => !key.startsWith("@")).length
	console.log(`✓ Pseudo-locale written — ${count} message(s) → ${PSEUDO_ARB}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
