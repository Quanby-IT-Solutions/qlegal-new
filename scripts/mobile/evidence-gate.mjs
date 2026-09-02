#!/usr/bin/env node
/**
 * evidence-gate.mjs — AC-A-01: the three-scale evidence pack exists and is current.
 *
 * Usage:
 *   node scripts/mobile/evidence-gate.mjs      (run after `flutter test`)
 *
 * The Standard Definition of Done requires "screenshots at 100% / 150% / 200% font scale
 * … attached to the PR", and AC-A-01 requires "zero layout defects on any screen at 100%,
 * 150% and 200% OS font scale". The FND-2 snapshot harness produces both the assertions
 * and the images, so the assertions are enforced the moment the tests run.
 *
 * The images are not. `SnapshotHarness.verify(capture: false)` is a legitimate option —
 * the catalogue gallery uses it, because a PNG tens of thousands of pixels tall is
 * evidence nobody opens — and it is one keystroke from being the default everywhere. This
 * gate is what stops the evidence pack quietly becoming empty while every test still
 * passes.
 *
 * Three assertions:
 *
 *   1. The pack exists and is not empty.
 *   2. Every screen that produced any evidence produced it at **all three** contractual
 *      scales. A pack with 100% and 150% but no 200% is the one that matters missing.
 *   3. Every image is newer than the last source change under `lib/`, so a pack from three
 *      commits ago cannot be submitted as evidence for today's build. This also catches
 *      orphans left behind when a snapshot is renamed — `pnpm test` clears the directory
 *      first so the pack only ever contains what the current suite produces.
 */
import { existsSync, readdirSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { pathToFileURL } from "node:url"

import { MOBILE_DIR } from "./lib/gates.mjs"

export const EVIDENCE_DIR = join(MOBILE_DIR, "build", "evidence")

/** The scales AC-A-01 names. Mirrors `SnapshotHarness.contractualScales`. */
export const CONTRACTUAL_SCALES = ["100", "150", "200"]

/** Every captured PNG, as `{ ticket, screen, scale, path, modified }`. */
export function collectEvidence(dir = EVIDENCE_DIR) {
	if (!existsSync(dir)) return []
	const found = []
	const walk = current => {
		for (const entry of readdirSync(current).sort()) {
			const full = join(current, entry)
			if (statSync(full).isDirectory()) {
				walk(full)
				continue
			}
			if (!entry.endsWith(".png")) continue
			const rel = relative(dir, full).split("\\").join("/")
			// `<ticket>/<screen>@<scale>.png`
			const match = /^(.+)\/(.+)@(.+)\.png$/.exec(rel)
			if (!match) continue
			found.push({
				ticket: match[1],
				screen: match[2],
				scale: match[3],
				path: rel,
				modified: statSync(full).mtimeMs,
			})
		}
	}
	walk(dir)
	return found
}

/**
 * Files a build rewrites without anyone editing them (`WN-199`).
 *
 * `flutter run` regenerates the localisation sources on every launch. Their content does
 * not change, but their mtime does — so this gate failed after merely *running the app*,
 * reporting 67 stale screenshots when `lib/` was byte-identical to the last commit. A gate
 * that cries wolf whenever someone opens the app is a gate people learn to skip past.
 *
 * Generated code is derived from files that are themselves checked here, so nothing is lost
 * by ignoring it: change the ARB and the ARB's own mtime moves.
 */
const GENERATED = [`${sep}generated${sep}`, ".g.dart", ".freezed.dart"]

const isGenerated = path => GENERATED.some(mark => path.includes(mark))

/** The most recent modification time of a hand-written source under `lib/`. */
export function newestSourceChange(dir = join(MOBILE_DIR, "lib")) {
	let newest = 0
	const walk = current => {
		for (const entry of readdirSync(current)) {
			const full = join(current, entry)
			const stat = statSync(full)
			if (stat.isDirectory()) {
				walk(full)
				continue
			}
			if (!entry.endsWith(".dart")) continue
			if (isGenerated(full)) continue
			if (stat.mtimeMs > newest) newest = stat.mtimeMs
		}
	}
	walk(dir)
	return newest
}

/** Screens whose evidence is missing one or more contractual scales. */
export function findIncompleteScreens(evidence) {
	const byScreen = new Map()
	for (const item of evidence) {
		// A `@greyscale` capture is SF-07 evidence, not a scale — it has no bearing on
		// whether the three-scale set is complete.
		if (!CONTRACTUAL_SCALES.includes(item.scale)) continue
		const key = `${item.ticket}/${item.screen}`
		if (!byScreen.has(key)) byScreen.set(key, new Set())
		byScreen.get(key).add(item.scale)
	}

	const incomplete = []
	for (const [screen, scales] of byScreen) {
		const missing = CONTRACTUAL_SCALES.filter(scale => !scales.has(scale))
		if (missing.length > 0) incomplete.push({ screen, missing })
	}
	return incomplete
}

export function evaluate({ evidence, sourceChangedAt }) {
	const incomplete = findIncompleteScreens(evidence)
	const stale = evidence.filter(item => item.modified < sourceChangedAt)
	return {
		evidence,
		incomplete,
		stale,
		empty: evidence.length === 0,
		clean: evidence.length > 0 && incomplete.length === 0 && stale.length === 0,
	}
}

function main() {
	const result = evaluate({
		evidence: collectEvidence(),
		sourceChangedAt: newestSourceChange(),
	})

	if (result.empty) {
		console.error("\n✗ AC-A-01 evidence gate failed — the pack is empty\n")
		console.error(
			"  No screenshots were captured. Run the tests first:\n\n" +
				"    pnpm --filter @repo/mobile test\n\n" +
				"  If they ran and the pack is still empty, a SnapshotHarness call is passing\n" +
				"  `capture: false` where it should not.\n"
		)
		process.exit(1)
	}

	if (!result.clean) {
		console.error("\n✗ AC-A-01 evidence gate failed\n")
		for (const entry of result.incomplete) {
			console.error(
				`  ✗ ${entry.screen} is missing ${entry.missing.map(s => `${s}%`).join(", ")}`
			)
		}
		if (result.stale.length > 0) {
			console.error(
				`  ✗ ${result.stale.length} image(s) predate the last change under lib/:\n` +
					result.stale.map(item => `      ${item.path}`).join("\n") +
					"\n\n    Either the pack describes an older build, or these are orphans left by a\n" +
					"    renamed snapshot. Both are fixed the same way, and `pnpm test` now does it\n" +
					"    automatically by clearing the directory first:\n\n" +
					"      pnpm --filter @repo/mobile test\n"
			)
		}
		process.exit(1)
	}

	const screens = new Set(result.evidence.map(item => `${item.ticket}/${item.screen}`))
	const tickets = new Set(result.evidence.map(item => item.ticket))
	console.log(
		`✓ AC-A-01 — ${result.evidence.length} screenshot(s) across ${screens.size} screen(s) ` +
			`and ${tickets.size} ticket(s), all three scales present`
	)
	console.log(`  ${relative(MOBILE_DIR, EVIDENCE_DIR)}/`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
