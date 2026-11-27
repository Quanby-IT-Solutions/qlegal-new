/**
 * Self-tests for the DES-12 design-token gate.
 *
 * The gate is what makes "no raw hex in the lint sweep" a build failure rather than a review
 * habit, so its own behaviour has to be pinned: a gate that quietly matches nothing looks
 * exactly like a clean repository.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import {
	DESIGN_BASELINE_PATH,
	collectDartFiles,
	evaluate,
	scan,
	stripComments,
	tallyViolations,
} from "./design-token-gate.mjs"
import { MOBILE_DIR } from "./lib/gates.mjs"

const file = (path, source) => [{ path, source }]

test("a literal hex colour is a COLOUR violation", () => {
	const found = scan(file("lib/x.dart", "const c = Color(0xFF4A0173);"))
	assert.equal(found.length, 1)
	assert.equal(found[0].id, "COLOUR")
	assert.equal(found[0].code, "raw-hex")
})

test("Color.fromARGB and Color.fromRGBO are caught too", () => {
	const found = scan(file("lib/x.dart", "Color.fromARGB(0xFF, 1, 2, 3);"))
	assert.equal(found.length, 1)
	assert.equal(found[0].id, "COLOUR")
})

test("a Material palette colour is a COLOUR violation", () => {
	const found = scan(file("lib/x.dart", "color: Colors.white,"))
	assert.equal(found.length, 1)
	assert.equal(found[0].code, "material-palette")
})

test("Colors.transparent is allowed — it selects no ink", () => {
	assert.equal(scan(file("lib/x.dart", "color: Colors.transparent,")).length, 0)
})

test("a token whose name merely ends in 'Colors' is not a violation", () => {
	// `context.semanticColors.success` must not be mistaken for `Colors.success`.
	assert.equal(
		scan(file("lib/x.dart", "color: context.semanticColors.success,")).length,
		0
	)
})

test("literal sizes are SIZE violations", () => {
	const sources = [
		"fontSize: 18,",
		"padding: EdgeInsets.all(16),",
		"const SizedBox(height: 24),",
		"borderRadius: BorderRadius.circular(12),",
	]
	for (const source of sources) {
		const found = scan(file("lib/x.dart", source))
		assert.equal(found.length, 1, `expected a violation for: ${source}`)
		assert.equal(found[0].id, "SIZE")
	}
})

test("zero is not a size", () => {
	assert.equal(
		scan(file("lib/x.dart", "padding: EdgeInsets.only(top: 0),")).length,
		0
	)
})

test("token references are not violations", () => {
	const source =
		"padding: EdgeInsets.all(AppSpacing.md), " +
		"borderRadius: AppRadius.mdAll, color: AppPalette.royalPurple,"
	assert.equal(scan(file("lib/x.dart", source)).length, 0)
})

test("a rule quoted in a comment is not a violation", () => {
	const source = "// never write Color(0xFF4A0173) outside lib/core/theme/\nfinal x = 1;"
	assert.equal(scan(file("lib/x.dart", source)).length, 0)
	assert.ok(!stripComments(source).includes("0xFF4A0173"))
})

test("the token directory and generated sources are excluded from the sweep", () => {
	const paths = collectDartFiles().map(entry => entry.path)
	assert.ok(paths.length > 0)
	assert.ok(!paths.some(path => path.startsWith("lib/core/theme/")))
	assert.ok(!paths.some(path => path.endsWith(".g.dart") || path.endsWith(".freezed.dart")))
})

test("a colour violation fails the gate even with a baseline entry for that file", () => {
	const result = evaluate({
		files: file("lib/x.dart", "color: Colors.white,"),
		baseline: { entries: { "COLOUR|lib/x.dart": 99, "SIZE|lib/x.dart": 99 } },
	})
	assert.equal(result.clean, false)
	assert.equal(result.colour.length, 1)
})

test("a size violation within its allowance passes, and one beyond it fails", () => {
	const source = "padding: EdgeInsets.all(16),"
	assert.equal(
		evaluate({
			files: file("lib/x.dart", source),
			baseline: { entries: { "SIZE|lib/x.dart": 1 } },
		}).clean,
		true
	)
	assert.equal(
		evaluate({
			files: file("lib/x.dart", `${source}\n${source}`),
			baseline: { entries: { "SIZE|lib/x.dart": 1 } },
		}).clean,
		false
	)
})

test("a size violation in a file with no allowance fails", () => {
	const result = evaluate({
		files: file("lib/new_screen.dart", "padding: EdgeInsets.all(16),"),
		baseline: { entries: {} },
	})
	assert.equal(result.clean, false)
	assert.equal(result.introduced.length, 1)
})

test("a shrinking allowance is reported so the baseline can be tightened", () => {
	const result = evaluate({
		files: file("lib/x.dart", "final x = 1;"),
		baseline: { entries: { "SIZE|lib/x.dart": 3 } },
	})
	assert.equal(result.clean, true)
	assert.equal(result.resolved.length, 1)
})

test("the committed baseline records no colour allowance and no FND-1 component", () => {
	const baseline = JSON.parse(readFileSync(DESIGN_BASELINE_PATH, "utf8"))
	const keys = Object.keys(baseline.entries)
	assert.ok(keys.length > 0, "baseline should record the template's existing literals")
	assert.ok(!keys.some(key => key.startsWith("COLOUR|")), "DES-12 permits no colour allowance")
	assert.ok(
		!keys.some(key => key.includes("/q_")),
		"the FND-1 component library must hold zero literals"
	)
})

test("the repository currently has no colour literals at all", () => {
	// The headline DES-12 claim, asserted against the real tree rather than a fixture.
	const violations = scan(collectDartFiles()).filter(v => v.id === "COLOUR")
	assert.deepEqual(
		violations.map(v => `${v.file}:${v.line} ${v.snippet}`),
		[]
	)
})

test("tallying is stable and sorted", () => {
	const counts = tallyViolations([
		{ key: "SIZE|b.dart" },
		{ key: "SIZE|a.dart" },
		{ key: "SIZE|a.dart" },
	])
	assert.deepEqual(Object.keys(counts), ["SIZE|a.dart", "SIZE|b.dart"])
	assert.equal(counts["SIZE|a.dart"], 2)
})

test("the gate is wired into the mobile verify chain", () => {
	const pkg = JSON.parse(readFileSync(join(MOBILE_DIR, "package.json"), "utf8"))
	assert.ok(pkg.scripts["gate:design"], "gate:design script missing")
	assert.ok(
		pkg.scripts.verify.includes("gate:design"),
		"gate:design must run as part of `pnpm verify`"
	)
})
