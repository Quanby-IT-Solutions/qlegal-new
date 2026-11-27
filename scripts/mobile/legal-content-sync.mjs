#!/usr/bin/env node
/**
 * legal-content-sync.mjs — SET-1 / FR-SET-05: the legal documents, from the web copy.
 *
 * Usage:
 *   node scripts/mobile/legal-content-sync.mjs           regenerate the Dart content
 *   node scripts/mobile/legal-content-sync.mjs --check    fail if it is out of date
 *
 * **Why a generator rather than a hand-typed Dart file.** DES-32 forbids the Developer from
 * authoring user-facing legal or regulatory statements, and the Terms of Use and Privacy
 * Policy are exactly that. The Client's approved wording already ships on the web product,
 * in two TypeScript content modules; this script copies it across character for character
 * so the app cannot drift from the documents the same account agreed to in the browser.
 *
 * Re-run it whenever the web copy changes. `--check` makes the drift visible in CI without
 * writing anything.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import { REPO_ROOT } from "./lib/gates.mjs"

/** `dart format`'s page width, which the generated file has to agree with. */
const DART_PAGE_WIDTH = 80

const WEB_DIR = join(REPO_ROOT, "apps", "web", "features", "legal", "lib")

export const DART_OUTPUT_PATH = join(
	REPO_ROOT,
	"apps",
	"mobile",
	"lib",
	"features",
	"settings",
	"data",
	"legal_content.dart"
)

/**
 * The two documents, in the order Settings offers them.
 *
 * `kind` is the Dart enum value the screen routes on; `source` is the web module the copy
 * comes from, named in the generated header so the next person can find it.
 */
const DOCUMENTS = [
	{
		kind: "termsOfUse",
		constant: "termsOfUse",
		source: "terms-of-use-content.ts",
		export: "TERMS_OF_USE",
	},
	{
		kind: "privacyPolicy",
		constant: "privacyPolicy",
		source: "privacy-policy-content.ts",
		export: "PRIVACY_POLICY",
	},
]

/**
 * Evaluates one web content module and returns its document object.
 *
 * The modules are a type import, optionally some interface declarations, and one exported
 * object literal of strings — so stripping the types leaves plain JavaScript data. Parsing
 * it this way rather than with a regex means a restructured document fails loudly here
 * instead of producing half a policy.
 */
export function readWebDocument(fileName, exportName) {
	let source = readFileSync(join(WEB_DIR, fileName), "utf8")
	source = source.replace(/^import type .*$/gm, "")
	source = source.replace(/export interface [\s\S]*?\n}\n/g, "")
	source = source.replace(
		new RegExp(`export const ${exportName}(?:: LegalPolicyDocument)? =`),
		"return"
	)
	// eslint-disable-next-line no-new-func -- the input is a checked-in content module, not user data.
	const document = new Function(source)()
	if (!document?.title || !document.effectiveDate || !document.sections?.length) {
		throw new Error(`${fileName}: ${exportName} is not a legal document any more`)
	}
	return document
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
 * One `name: <String>[...]` field, wrapped the way `dart format` would wrap it.
 *
 * A single short item collapses onto one line — `dart format` does that, and a generated
 * file that the formatter then rewrites can never be checked for drift (`--check`).
 */
function stringField(name, values, indent) {
	const single = `${indent}${name}: <String>[${dartString(values[0])}],`
	if (values.length === 1 && single.length <= DART_PAGE_WIDTH) return single
	const inner = values.map(value => `${indent}  ${dartString(value)},`).join("\n")
	return `${indent}${name}: <String>[\n${inner}\n${indent}],`
}

function clause(node, indent) {
	const lines = [`${indent}LegalClause(`, `${indent}  heading: ${dartString(node.title)},`]
	if (node.paragraphs?.length) {
		lines.push(stringField("paragraphs", node.paragraphs, `${indent}  `))
	}
	if (node.bullets?.length) {
		lines.push(stringField("bullets", node.bullets, `${indent}  `))
	}
	lines.push(`${indent}),`)
	return lines.join("\n")
}

function section(node, indent) {
	const lines = [`${indent}LegalSection(`, `${indent}  heading: ${dartString(node.title)},`]
	if (node.paragraphs?.length) {
		lines.push(stringField("paragraphs", node.paragraphs, `${indent}  `))
	}
	if (node.bullets?.length) {
		lines.push(stringField("bullets", node.bullets, `${indent}  `))
	}
	if (node.subsections?.length) {
		const clauses = node.subsections.map(sub => clause(sub, `${indent}    `)).join("\n")
		lines.push(`${indent}  clauses: <LegalClause>[\n${clauses}\n${indent}  ],`)
	}
	lines.push(`${indent}),`)
	return lines.join("\n")
}

function document(entry, doc) {
	const sections = doc.sections.map(node => section(node, "    ")).join("\n")
	return [
		`/// ${doc.title} — mirrored from \`apps/web/features/legal/lib/${entry.source}\`.`,
		`const LegalDocument ${entry.constant} = LegalDocument(`,
		`  kind: LegalDocumentKind.${entry.kind},`,
		`  heading: ${dartString(doc.title)},`,
		`  effectiveDate: ${dartString(doc.effectiveDate)},`,
		stringField("intro", doc.intro, "  "),
		`  sections: <LegalSection>[`,
		sections,
		`  ],`,
		`);`,
	].join("\n")
}

export function generateDart() {
	const documents = DOCUMENTS.map(entry => ({
		entry,
		doc: readWebDocument(entry.source, entry.export),
	}))

	return `${[
		"// GENERATED FILE — DO NOT EDIT BY HAND.",
		"//",
		"// Run `node scripts/mobile/legal-content-sync.mjs` to regenerate it from the web copy in",
		"// `apps/web/features/legal/lib/`. The wording is the Client's approved legal text, which",
		"// DES-32 forbids the Developer from authoring or editing — so it is copied, never retyped,",
		"// and the same account reads the same documents in the app as in the browser.",
		"",
		"import 'package:mobile/features/settings/domain/legal_document.dart';",
		"",
		documents.map(({ entry, doc }) => document(entry, doc)).join("\n\n"),
		"",
		"/// Both documents, in the order Settings offers them (FR-SET-05).",
		"const List<LegalDocument> legalDocuments = <LegalDocument>[",
		...documents.map(({ entry }) => `  ${entry.constant},`),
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
		console.log("✓ FR-SET-05 — the app's legal documents match the web copy")
		return
	}
	if (check) {
		console.error(
			"✗ FR-SET-05 — apps/mobile/.../data/legal_content.dart is out of date.\n" +
				"  Run: node scripts/mobile/legal-content-sync.mjs"
		)
		process.exitCode = 1
		return
	}
	writeFileSync(DART_OUTPUT_PATH, generated)
	console.log(`✓ wrote ${DART_OUTPUT_PATH}`)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main()
