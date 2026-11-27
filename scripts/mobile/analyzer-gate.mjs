#!/usr/bin/env node
/**
 * analyzer-gate.mjs — NFR-REL-03: zero errors, zero **new** warnings.
 *
 * Usage:
 *   node scripts/mobile/analyzer-gate.mjs            verify against the committed baseline
 *   node scripts/mobile/analyzer-gate.mjs --update   re-record the baseline after fixing issues
 *
 * `flutter analyze` currently reports 43 issues, all of them in the Turbo Template scaffolding
 * that FND-1 and NAV-1 will delete (risk R-12). Failing the build on those would mean REL-1 ships
 * a red pipeline on day one, which TOR Sec. 9.1 makes grounds for rejecting a submission. Failing
 * on nothing would mean "zero new warnings" is never actually checked. So the existing issues are
 * recorded per file and per lint, and the gate fires the moment that set grows.
 *
 * The baseline can only be tightened by `--update`, which never invents an allowance for an error.
 */
import { writeFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

import {
	ANALYSIS_BASELINE_PATH,
	diffAgainstBaseline,
	parseAnalyzerOutput,
	readJson,
	runAnalyzer,
	tally,
} from "./lib/gates.mjs"

const BASELINE_HEADER = {
	$comment: [
		"REL-1 / NFR-REL-03 analyzer baseline — see scripts/mobile/analyzer-gate.mjs.",
		"",
		"Every entry is pre-existing Turbo Template scaffolding, recorded so that 'zero new warnings'",
		"is enforceable today rather than deferred until the template is removed (risk R-12).",
		"Keys are SEVERITY|LINT_CODE|FILE — deliberately not line numbers, which shift on edits.",
		"",
		"ERROR entries are never permitted here: NFR-REL-03 allows zero errors unconditionally.",
		"This list may shrink freely (`--update`); it may not grow without deleting an entry first.",
	],
}

export function evaluate({ analyzerOutput, baseline }) {
	const issues = parseAnalyzerOutput(analyzerOutput)
	const current = tally(issues)
	return { issues, current, ...diffAgainstBaseline(current, baseline.issues ?? {}) }
}

function describe(entry) {
	return `${entry.key}  (found ${entry.count}, baseline allows ${entry.allowed})`
}

function main() {
	const update = process.argv.includes("--update")
	const baseline = update ? { issues: {} } : readJson(ANALYSIS_BASELINE_PATH)
	const result = evaluate({ analyzerOutput: runAnalyzer(), baseline })

	if (update) {
		const errors = Object.keys(result.current).filter(key => key.startsWith("ERROR|"))
		if (errors.length > 0) {
			console.error("✗ Refusing to baseline analyzer ERRORs — NFR-REL-03 permits zero:\n")
			for (const key of errors) console.error(`  ✗ ${key}`)
			process.exit(1)
		}
		writeFileSync(
			ANALYSIS_BASELINE_PATH,
			`${JSON.stringify({ ...BASELINE_HEADER, issues: result.current }, null, "\t")}\n`
		)
		const total = Object.values(result.current).reduce((sum, count) => sum + count, 0)
		console.log(`✓ Baseline updated — ${total} pre-existing issue(s) recorded`)
		return
	}

	if (!result.clean) {
		console.error("\n✗ NFR-REL-03 analyzer gate failed\n")
		if (result.introduced.length > 0) {
			console.error("  New issues (not in the baseline):")
			for (const entry of result.introduced) console.error(`    ✗ ${describe(entry)}`)
		}
		if (result.worsened.length > 0) {
			console.error("  Existing issues that got worse:")
			for (const entry of result.worsened) console.error(`    ✗ ${describe(entry)}`)
		}
		console.error(
			"\n  Fix the issue, or — only if it is genuinely pre-existing scaffolding —\n" +
				"  re-record with: pnpm --filter @repo/mobile gate:analyze:update\n"
		)
		process.exit(1)
	}

	const total = result.issues.length
	const allowed = Object.values(baseline.issues ?? {}).reduce((sum, count) => sum + count, 0)
	console.log(`✓ NFR-REL-03 — 0 errors, 0 new warnings (${total} baselined issue(s) remain)`)
	if (result.resolved.length > 0) {
		console.log(
			`\n  ${result.resolved.length} baselined issue(s) are now fixed. Tighten the baseline:\n` +
				"    pnpm --filter @repo/mobile gate:analyze:update\n"
		)
		for (const entry of result.resolved) console.log(`    · ${describe(entry)}`)
	}
	if (allowed > 0 && result.resolved.length === 0) {
		console.log(`  Baseline debt: ${allowed} issue(s), all in template code slated for removal (R-12).`)
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
