#!/usr/bin/env node
/**
 * coverage-gate.mjs — NFR-REL-04: ≥ 70% business-logic coverage, widget tests for every
 * onboarding screen, integration test for the primary journey.
 *
 * Usage:
 *   node scripts/mobile/coverage-gate.mjs            verify (expects apps/mobile/coverage/lcov.info)
 *   node scripts/mobile/coverage-gate.mjs --update    raise the ratchet floor to current coverage
 *
 * Reports the three populations NFR-REL-04 names separately. A single blended percentage would let
 * generated code and widget coverage mask thin business-logic testing, which is the one number the
 * requirement actually fixes.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"
import { pathToFileURL } from "node:url"

import {
	COVERAGE_GATE_PATH,
	LCOV_PATH,
	MOBILE_DIR,
	classifyCoverage,
	matchesAny,
	parseLcov,
	percentage,
	readJson,
} from "./lib/gates.mjs"

/** Recursively list files under a directory, as mobile-relative paths. */
function listFiles(root, directory = root) {
	if (!existsSync(directory)) return []
	const out = []
	for (const entry of readdirSync(directory, { withFileTypes: true })) {
		const full = join(directory, entry.name)
		if (entry.isDirectory()) out.push(...listFiles(root, full))
		else out.push(relative(MOBILE_DIR, full))
	}
	return out
}

/**
 * NFR-REL-04's per-screen widget-test obligation. Resolves to "nothing required" until ONB-1..11
 * land, then arms itself: every onboarding screen must have a matching widget test.
 */
/** Generated Dart: `*.g.dart`, `*.freezed.dart`. Never a screen, never testable directly. */
export function isGenerated(file) {
	return /\.(g|freezed)\.dart$/.test(file)
}

export function evaluateOnboardingScreens(config, files) {
	const gate = config.onboardingScreenGate
	const screens = files.filter(
		file =>
			matchesAny(file, [gate.screenGlob]) &&
			// Generated sources are not screens. `*.g.dart` sits beside the file it was
			// generated from and matches the same glob, so without this the gate demands a
			// widget test for a Riverpod provider file — found at ONB-5, whose route is the
			// first onboarding screen with generated code beside it.
			!isGenerated(file) &&
			!gate.ignoreScreens.includes(file)
	)
	const tests = files.filter(file => matchesAny(file, [gate.testGlob]))

	const testNames = new Set(
		tests.map(file => file.split("/").pop().replace(/_test\.dart$/, ""))
	)
	const untested = screens.filter(
		screen => !testNames.has(screen.split("/").pop().replace(/\.dart$/, ""))
	)

	return { screens, tests, untested, satisfied: untested.length === 0 }
}

/**
 * NFR-REL-04's third population: an integration test of the **primary end-to-end journey**.
 *
 * It arms on the same signal as the widget-test gate — the existence of onboarding screens. Before
 * ONB-1 lands there is no journey to drive end to end, and a gate that demands a test for a flow
 * that does not exist can only be satisfied by an empty test, which is worse than no gate at all.
 * From the first screen onward it is binding, and no ticket has to remember to switch it on.
 */
export function evaluateIntegrationTest(config, files) {
	const gate = config.integrationTestGate
	const journeyExists = files.some(
		file =>
			matchesAny(file, [config.onboardingScreenGate.screenGlob]) &&
			!isGenerated(file) &&
			!config.onboardingScreenGate.ignoreScreens.includes(file)
	)
	const tests = files.filter(file => matchesAny(file, [gate.testGlob]))
	const primary = tests.filter(file => matchesAny(file, [gate.primaryJourneyGlob]))

	return {
		required: journeyExists,
		tests,
		primary,
		satisfied: !journeyExists || primary.length > 0,
	}
}

export function evaluate({ lcov, config, files }) {
	const groups = classifyCoverage(parseLcov(lcov), config)
	const businessLogic = percentage(groups.businessLogic)
	const ui = percentage(groups.ui)
	const onboarding = evaluateOnboardingScreens(config, files)
	const integration = evaluateIntegrationTest(config, files)

	const meetsFloor = businessLogic.pct >= config.floor
	const meetsTarget = businessLogic.pct >= config.target
	const hardGate = config.floor >= config.target

	return {
		groups,
		businessLogic,
		ui,
		onboarding,
		integration,
		meetsFloor,
		meetsTarget,
		hardGate,
		passed:
			(hardGate ? meetsTarget : meetsFloor) && onboarding.satisfied && integration.satisfied,
	}
}

function main() {
	const update = process.argv.includes("--update")
	const config = readJson(COVERAGE_GATE_PATH)

	if (!existsSync(LCOV_PATH)) {
		console.error(
			`✗ No coverage report at ${relative(MOBILE_DIR, LCOV_PATH)}.\n` +
				"  Run: pnpm --filter @repo/mobile test:cov"
		)
		process.exit(1)
	}

	const result = evaluate({
		lcov: readFileSync(LCOV_PATH, "utf8"),
		config,
		files: [
			...listFiles(join(MOBILE_DIR, "lib")),
			...listFiles(join(MOBILE_DIR, "test")),
			...listFiles(join(MOBILE_DIR, "integration_test")),
		],
	})

	if (update) {
		if (result.businessLogic.pct <= config.floor) {
			console.log(
				`Floor stays at ${config.floor}% — measured ${result.businessLogic.pct}% is not higher. ` +
					"The ratchet only turns one way."
			)
			return
		}
		const raised = Math.min(result.businessLogic.pct, config.target)
		writeFileSync(COVERAGE_GATE_PATH, `${JSON.stringify({ ...config, floor: raised }, null, "\t")}\n`)
		console.log(`✓ Floor raised ${config.floor}% → ${raised}% (target ${config.target}%)`)
		return
	}

	const { businessLogic, ui, onboarding, integration } = result
	console.log("\nNFR-REL-04 coverage gate\n")
	console.log(
		`  Business logic   ${businessLogic.pct}%  (${businessLogic.hit}/${businessLogic.found} lines, ` +
			`${result.groups.businessLogic.length} files)`
	)
	console.log(
		`  UI               ${ui.pct}%  (${ui.hit}/${ui.found} lines, ${result.groups.ui.length} files) ` +
			"— gated per screen, not by percentage"
	)
	console.log(`  Generated/excluded  ${result.groups.excluded.length} files`)
	console.log(
		`  Onboarding screens  ${onboarding.screens.length} present, ` +
			`${onboarding.screens.length - onboarding.untested.length} with widget tests`
	)

	console.log(
		`  Primary journey     ${
			integration.required
				? `${integration.primary.length} integration test(s) — required`
				: "not required yet (no onboarding screen exists to drive)"
		}`
	)

	if (!onboarding.satisfied) {
		console.error("\n✗ Onboarding screens without a widget test (NFR-REL-04):")
		for (const screen of onboarding.untested) console.error(`    ✗ ${screen}`)
	}

	if (!integration.satisfied) {
		console.error(
			"\n✗ NFR-REL-04 requires an integration test of the primary end-to-end journey.\n" +
				`    Expected a file matching ${config.integrationTestGate.primaryJourneyGlob}`
		)
	}

	if (result.hardGate) {
		if (!result.meetsTarget) {
			console.error(
				`\n✗ Business-logic coverage ${businessLogic.pct}% is below the contractual ` +
					`${config.target}% (NFR-REL-04).\n`
			)
			process.exit(1)
		}
		console.log(`\n✓ Business-logic coverage meets the contractual ${config.target}%.`)
	} else if (!result.meetsFloor) {
		console.error(
			`\n✗ Business-logic coverage ${businessLogic.pct}% dropped below the ratchet floor ` +
				`${config.floor}%.\n  Coverage may not regress. Add tests for what this change touched.\n`
		)
		process.exit(1)
	} else if (result.meetsTarget) {
		// Measured coverage has overtaken the contractual number while the floor is still
		// below it. Reporting that as "N points below the target" — which it did, as a
		// negative number — reads as a failure at the moment the requirement is first met.
		console.log(
			`\n  Business-logic coverage ${businessLogic.pct}% meets the contractual ` +
				`${config.target}% (NFR-REL-04), but the ratchet floor is still ${config.floor}%.`
		)
		console.log(
			"  Raise it to make the contractual number enforced rather than merely reached:\n" +
				"    pnpm --filter @repo/mobile gate:coverage:update"
		)
	} else {
		console.log(
			`\n  Ratchet floor ${config.floor}% held. **${
				Math.round((config.target - businessLogic.pct) * 10) / 10
			} points below the contractual ${config.target}%** — owed by M2, tracked as risk R-14.`
		)
		console.log("  Raise the floor after adding tests: pnpm --filter @repo/mobile gate:coverage:update")
	}

	if (!result.passed) process.exit(1)
	console.log("")
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
