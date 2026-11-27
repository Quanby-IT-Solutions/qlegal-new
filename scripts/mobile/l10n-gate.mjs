#!/usr/bin/env node
/**
 * l10n-gate.mjs — LOC-1: the catalogue, the generated code and the pseudo-locale agree.
 *
 * Usage:
 *   node scripts/mobile/l10n-gate.mjs
 *
 * The localisation architecture has three artefacts that must stay in step: the ARB
 * catalogue a human edits, the Dart `flutter gen-l10n` compiles from it, and the
 * pseudo-locale that supplies the SF-16 / AC-A-13 longest-string sample. Any two of the
 * three can drift silently:
 *
 *   * Add a string and forget to regenerate → the app will not compile, which is fine.
 *   * Add a string, regenerate the Dart, forget the pseudo-locale → **AC-A-13 is verified
 *     against stale content and reports a pass it did not earn.** This is the one that
 *     matters, and it is invisible without a check.
 *   * Add a locale without translating a key → the string falls back to English at
 *     runtime, and a half-Filipino screen ships looking deliberate.
 *
 * Three assertions, one per failure:
 *
 *   1. The pseudo-locale is current with `app_en.arb`.
 *   2. The committed generated Dart is what `flutter gen-l10n` produces today. Generated
 *      sources are committed so a fresh clone can `analyze` and `test` with no pre-step;
 *      committing them is only safe if something checks they are honest.
 *   3. `untranslated.json` is empty — every locale covers every key.
 */
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import { buildPseudoArb, PSEUDO_ARB, render, TEMPLATE_ARB } from "./pseudo-localise.mjs"
import { MOBILE_DIR } from "./lib/gates.mjs"

export const GENERATED_DIR = join(MOBILE_DIR, "lib", "core", "l10n", "generated")
export const UNTRANSLATED_PATH = join(
	MOBILE_DIR,
	"lib",
	"core",
	"l10n",
	"arb",
	"untranslated.json"
)

/** Snapshots the generated directory so it can be compared after regeneration. */
export function snapshotGenerated(dir = GENERATED_DIR) {
	if (!existsSync(dir)) return {}
	const snapshot = {}
	for (const name of readdirSync(dir).sort()) {
		if (!name.endsWith(".dart")) continue
		snapshot[name] = readFileSync(join(dir, name), "utf8")
	}
	return snapshot
}

export function diffSnapshots(before, after) {
	const names = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()
	return names.filter(name => before[name] !== after[name])
}

export function checkPseudo() {
	const template = JSON.parse(readFileSync(TEMPLATE_ARB, "utf8"))
	const expected = render(buildPseudoArb(template))
	const actual = existsSync(PSEUDO_ARB) ? readFileSync(PSEUDO_ARB, "utf8") : null
	return {
		ok: actual === expected,
		missing: actual === null,
		messages: Object.keys(template).filter(key => !key.startsWith("@")).length,
	}
}

export function checkUntranslated() {
	if (!existsSync(UNTRANSLATED_PATH)) return { ok: true, entries: {} }
	const entries = JSON.parse(readFileSync(UNTRANSLATED_PATH, "utf8"))
	return { ok: Object.keys(entries).length === 0, entries }
}

function main() {
	const failures = []

	const pseudo = checkPseudo()
	if (!pseudo.ok) {
		failures.push(
			pseudo.missing
				? "The SF-16 pseudo-locale is missing."
				: "The SF-16 pseudo-locale is out of date with app_en.arb, so AC-A-13 would be\n" +
					"    verified against stale content."
		)
	}

	const before = snapshotGenerated()
	try {
		execFileSync("flutter", ["gen-l10n"], {
			cwd: MOBILE_DIR,
			stdio: ["ignore", "pipe", "pipe"],
		})
	} catch (error) {
		console.error("\n✗ `flutter gen-l10n` failed:\n")
		console.error(String(error.stderr ?? error.stdout ?? error.message))
		process.exit(1)
	}
	const changed = diffSnapshots(before, snapshotGenerated())
	if (changed.length > 0) {
		failures.push(
			`The committed localisations are stale — regeneration changed ${changed.join(", ")}.`
		)
	}

	const untranslated = checkUntranslated()
	if (!untranslated.ok) {
		const summary = Object.entries(untranslated.entries)
			.map(([locale, keys]) => `${locale}: ${keys.length} key(s)`)
			.join(", ")
		failures.push(
			`Untranslated messages would fall back to English at runtime — ${summary}.`
		)
	}

	if (failures.length > 0) {
		console.error("\n✗ LOC-1 localisation gate failed\n")
		for (const failure of failures) console.error(`  ✗ ${failure}`)
		console.error(
			"\n  Regenerate both artefacts:\n\n" +
				"    pnpm --filter @repo/mobile l10n:pseudo\n"
		)
		process.exit(1)
	}

	console.log(
		`✓ NFR-LOC-01 / SF-16 — catalogue, generated code and pseudo-locale agree ` +
			`(${pseudo.messages} message(s), 0 untranslated)`
	)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
