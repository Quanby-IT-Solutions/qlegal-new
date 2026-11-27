#!/usr/bin/env node
/**
 * faq-content-sync.mjs — SUP-1 / FR-SUP-05: the published questions, from the web copy.
 *
 * Usage:
 *   node scripts/mobile/faq-content-sync.mjs           regenerate the Dart content
 *   node scripts/mobile/faq-content-sync.mjs --check    fail if it is out of date
 *
 * The sibling of `legal-content-sync.mjs`, and for the same reason: the answers on the
 * website are the Client's, they are the ones a caller will have read before they open the
 * app, and an app that answers the same question differently is worse than one that does
 * not answer it at all. So the wording is copied rather than retyped, and `--check` makes
 * any drift a failing gate instead of a discovery.
 *
 * The app keeps its own five plain-language questions alongside these (`FaqItem` in
 * `help_entry.dart`). They answer what a person getting a document notarised asks — what a
 * jurat is, which IDs work — which the website's FAQ, written for notaries enrolling, does
 * not cover. Neither set replaces the other.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { REPO_ROOT } from "./lib/gates.mjs"

/** `dart format`'s page width, which the generated file has to agree with. */
const DART_PAGE_WIDTH = 80

/**
 * The NotarioPH website's FAQ lives on another branch (`mt/notario-merged-web`), so this
 * branch carries a vendored snapshot of it rather than reading `apps/web`, whose FAQ is the
 * QLegal site's. See `faq-source/notarioph/README.md` for where it came from and how to
 * refresh it.
 */
const SOURCE_ROOT = join(REPO_ROOT, "scripts", "mobile", "faq-source", "notarioph")
const FAQ_MODULE = join(SOURCE_ROOT, "faq-content.ts")

/**
 * The brand the snapshot's `@/core/brand/brand` import names. The only alias the snapshot
 * imports, so it is stubbed here instead of vendoring the brand module. The text is the
 * owner's brand line exactly, "Notario.PH by Qlegal" (`packages/contracts`' NOTARIOPH
 * constant spells it "QLegal").
 */
const VIRTUAL_MODULES = {
	"@/core/brand/brand": {
		brand: { name: "Notario.PH by Qlegal", shortName: "Notario.PH" },
	},
}

/**
 * Spelling the app corrects on the way through, applied to every string of the snapshot.
 *
 * **Spelling only, never wording.** The answers are the Client's published words and the
 * app repeats them as written; a misspelling of the product's own credit unit is not a
 * wording choice. The website's copy carries "QRedits" three times beside "Qredit(s)",
 * which every other screen in the app uses (MQA-13 T, 2026-11-09). The same fix was handed
 * to the web team; once the website carries it, a refreshed snapshot makes the entry a
 * no-op and it can be deleted.
 */
export const SPELLING_CORRECTIONS = [[/\bQRedits\b/g, "Qredits"]]

/** [value] with [SPELLING_CORRECTIONS] applied to every string inside it. */
export function corrected(value) {
	if (typeof value === "string") {
		return SPELLING_CORRECTIONS.reduce((text, [pattern, fix]) => text.replace(pattern, fix), value)
	}
	if (Array.isArray(value)) return value.map(corrected)
	if (value && typeof value === "object") {
		return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, corrected(inner)]))
	}
	return value
}

export const DART_OUTPUT_PATH = join(
	REPO_ROOT,
	"apps",
	"mobile",
	"lib",
	"features",
	"help",
	"data",
	"published_faq_content.dart"
)

/**
 * Evaluates a web content module and returns its named exports.
 *
 * **A three-line module loader rather than a TypeScript runner.** The FAQ is spread across
 * three modules that import each other (`faq-content` ← `faq-fees-policies-content` ←
 * `business-token-policy-content`), and all three are plain data: type imports, a few
 * consts, and exported arrays of objects. Stripping the types leaves JavaScript, so the
 * dependencies are resolved by recursion and handed in as parameters. That keeps this gate
 * dependency-free — it has to run in CI before anything installs the web workspace.
 */
export function loadModule(absolutePath, cache = new Map()) {
	const path = absolutePath.endsWith(".ts") ? absolutePath : `${absolutePath}.ts`
	const cached = cache.get(path)
	if (cached) return cached

	let source = readFileSync(path, "utf8")
	// Type-only syntax, which the values never depend on.
	source = source.replace(/^import\s+type\s+[\s\S]*?from\s+"[^"]+"\s*$/gm, "")
	source = source.replace(/\s+as const\b/g, "")

	const scope = new Map()
	for (const match of source.matchAll(/^import\s*\{([^}]*)\}\s*from\s*"([^"]+)"\s*$/gm)) {
		const dependency =
			VIRTUAL_MODULES[match[2]] ?? loadModule(resolveSpecifier(match[2], path), cache)
		for (const name of match[1].split(",")) {
			const identifier = name.trim()
			if (!identifier) continue
			if (!(identifier in dependency)) {
				throw new Error(`${match[2]} does not export ${identifier}`)
			}
			scope.set(identifier, dependency[identifier])
		}
	}

	const exported = []
	const declaration = /^(export )?const (\w+)\s*(?::[^=]*)?=\s*/gm
	for (const match of source.matchAll(declaration)) {
		const name = match[2]
		const from = match.index + match[0].length
		const expression = source.slice(from, endOfExpression(source, from))
		// eslint-disable-next-line no-new-func -- the input is a checked-in content module, not user data.
		const value = new Function(...scope.keys(), `return (${expression})`)(...scope.values())
		scope.set(name, value)
		if (match[1]) exported.push(name)
	}
	if (exported.length === 0) throw new Error(`${path} exports no content`)

	const module = Object.fromEntries(exported.map(name => [name, scope.get(name)]))
	cache.set(path, module)
	return module
}

/**
 * Where one `const` initialiser ends.
 *
 * Bracket depth with string awareness, rather than a regex: every initialiser in these
 * modules is a multi-line array or object literal full of prose that contains braces,
 * quotes and semicolons of its own.
 */
function endOfExpression(source, from) {
	let depth = 0
	let quote = null
	for (let index = from; index < source.length; index++) {
		const character = source[index]
		if (quote) {
			if (character === "\\") index++
			else if (character === quote) quote = null
			continue
		}
		if (character === "'" || character === '"' || character === "`") {
			quote = character
			continue
		}
		if ("([{".includes(character)) depth++
		else if (")]}".includes(character)) depth--
		else if (depth === 0 && (character === ";" || character === "\n")) {
			// A line break only ends it where the next line starts a new statement.
			const rest = source.slice(index + 1).match(/^\s*(\S)/)
			if (character === ";" || !rest || !"+.?:,)]}".includes(rest[1])) return index
		}
	}
	return source.length
}

function resolveSpecifier(specifier, fromPath) {
	if (specifier.startsWith("@/")) return join(SOURCE_ROOT, specifier.slice(2))
	return resolve(dirname(fromPath), specifier)
}

/** A Dart single-quoted string literal. `$` is the interpolation sigil, so it escapes too. */
export function dartString(value) {
	const escaped = value
		.replace(/\\/g, "\\\\")
		.replace(/'/g, "\\'")
		.replace(/\$/g, "\\$")
		.replace(/\n/g, "\\n")
	return `'${escaped}'`
}

/**
 * A stable id for one question, used by the app to address an answer.
 *
 * Derived from the question rather than from its position: an FAQ gains and loses entries,
 * and an index would silently re-point a link at a different answer.
 */
export function slugify(question) {
	return question
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/(^-|-$)/g, "")
		.slice(0, 60)
}

/**
 * A `<String>[...]` literal, wrapped the way `dart format` would wrap it.
 *
 * `prefix` is whatever precedes it on the line — `headers: `, or a whole `const` header.
 * A generated file the formatter then rewrites can never be checked for drift (`--check`),
 * so the generator has to make the same call the formatter would.
 */
function stringList(values, indent, prefix = "") {
	const single = `<String>[${values.map(dartString).join(", ")}]`
	if (`${indent}${prefix}${single},`.length <= DART_PAGE_WIDTH) return single
	const inner = values.map(value => `${indent}  ${dartString(value)},`).join("\n")
	return `<String>[\n${inner}\n${indent}]`
}

/** `Name(argument),` — broken onto its own line when it will not fit. */
function call(name, argument, indent) {
	const single = `${indent}${name}(${argument}),`
	// A sole collection argument hugs the parentheses, however long it runs.
	if (single.length <= DART_PAGE_WIDTH || argument.includes("\n")) return single
	return `${indent}${name}(\n${indent}  ${argument},\n${indent}),`
}

/** `name: value,` — the value dropped to a continuation line when it will not fit. */
function named(name, value, indent) {
	const single = `${indent}${name}: ${value},`
	if (single.length <= DART_PAGE_WIDTH || value.includes("\n")) return single
	return `${indent}${name}:\n${indent}    ${value},`
}

/** One block, as its Dart counterpart in `published_faq.dart`. */
function block(node, indent) {
	switch (node.type) {
		case "p":
			return call("FaqParagraph", dartString(node.text), indent)
		case "h":
			return call("FaqHeading", dartString(node.text), indent)
		case "note":
			return call("FaqNote", dartString(node.text), indent)
		case "ul":
			return call("FaqBullets", stringList(node.items, indent, "FaqBullets("), indent)
		case "ol":
			return call("FaqSteps", stringList(node.items, indent, "FaqSteps("), indent)
		case "table": {
			const rows = node.rows
				.map(row => `${indent}    ${stringList(row, `${indent}    `)},`)
				.join("\n")
			return [
				`${indent}FaqTable(`,
				named("headers", stringList(node.headers, `${indent}  `, "headers: "), `${indent}  `),
				`${indent}  rows: <List<String>>[`,
				rows,
				`${indent}  ],`,
				`${indent}),`,
			].join("\n")
		}
		default:
			throw new Error(`the web FAQ grew a "${node.type}" block this generator cannot draw`)
	}
}

function entry(faq) {
	const blocks = faq.blocks.map(node => block(node, "      ")).join("\n")
	const lines = [
		`  PublishedFaq(`,
		named("id", dartString(slugify(faq.question)), "    "),
		named("category", dartString(faq.category), "    "),
		named("question", dartString(faq.question), "    "),
	]
	lines.push(`    blocks: <FaqBlock>[`, blocks, `    ],`, `  ),`)
	return lines.join("\n")
}

export function generateDart() {
	const loaded = loadModule(FAQ_MODULE)
	const faqs = corrected(loaded.faqs)
	const faqCategories = corrected(loaded.faqCategories)
	if (!Array.isArray(faqs) || faqs.length === 0) {
		throw new Error("faq-content.ts no longer exports a list of questions")
	}

	const ids = new Set()
	for (const faq of faqs) {
		const id = slugify(faq.question)
		if (ids.has(id)) throw new Error(`two questions share the id "${id}"`)
		ids.add(id)
	}

	return `${[
		"// GENERATED FILE — DO NOT EDIT BY HAND.",
		"//",
		"// Run `node scripts/mobile/faq-content-sync.mjs` to regenerate it from the NotarioPH web",
		"// copy snapshot in `scripts/mobile/faq-source/notarioph/`. These are the Client's",
		"// published answers: the app shows the same words as the website, because a caller who",
		"// read one and is told the other is being given two answers to one question.",
		"",
		"import 'package:mobile/features/help/domain/published_faq.dart';",
		"",
		"/// The categories the website groups its questions under, in its order.",
		`const List<String> publishedFaqCategories = ${stringList(
			[...faqCategories],
			"",
			"const List<String> publishedFaqCategories = "
		)};`,
		"",
		"/// Every published question, in the order the website lists them (FR-SUP-05).",
		"const List<PublishedFaq> publishedFaqs = <PublishedFaq>[",
		faqs.map(entry).join("\n"),
		"];",
		"",
	].join("\n")}`
}

function main() {
	const generated = generateDart()
	const check = process.argv.includes("--check")
	let current = ""
	try {
		current = readFileSync(DART_OUTPUT_PATH, "utf8")
	} catch {
		current = ""
	}

	if (current === generated) {
		console.log("✓ FR-SUP-05 — the app's published questions match the web copy")
		return
	}
	if (check) {
		console.error(
			"✗ FR-SUP-05 — apps/mobile/.../data/published_faq_content.dart is out of date.\n" +
				"  Run: node scripts/mobile/faq-content-sync.mjs"
		)
		process.exitCode = 1
		return
	}
	writeFileSync(DART_OUTPUT_PATH, generated)
	console.log(`✓ wrote ${DART_OUTPUT_PATH}`)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main()
