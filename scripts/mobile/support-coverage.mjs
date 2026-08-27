#!/usr/bin/env node
/**
 * support-coverage.mjs — AC-F-06 / SF-27: help on 100% of screens, audited.
 *
 * Usage:
 *   node scripts/mobile/support-coverage.mjs
 *
 * SF-27's stated verification method is a "screen inventory audit against the FR-NAV-07
 * registry — every screen enumerated with evidence of the support affordance", and AC-F-06
 * repeats it. DOMAIN-MODEL adds the rule that makes it work: *"a screen missing from the
 * registry is a defect, not an exemption."*
 *
 * **This audit verifies; it does not enforce.** FND-4's technical note is explicit —
 * "implement as a route-level wrapper so new screens inherit it by default — the audit
 * then verifies, not enforces". `SupportScope` wraps the Navigator inside
 * `MaterialApp.builder`, so coverage is a property of where it is mounted rather than of
 * what each screen remembered. What this script checks is that the mounting is still true,
 * and that no screen has been given its own help button instead.
 *
 * Three assertions:
 *
 *   1. **The wrapper is mounted above the Navigator.** If `SupportScope` stops wrapping
 *      `MaterialApp.builder`'s child, coverage silently drops to zero while every screen
 *      still compiles.
 *   2. **No screen defines its own support affordance.** Per-screen help buttons are how
 *      coverage gaps get hidden: a screen with its own button looks covered in a
 *      screenshot and is unreachable the moment that screen changes.
 *   3. **Every registered route is enumerated in the evidence table.** The table is the
 *      AC-F-06 artefact.
 *
 * **On the registry.** FR-NAV-07's published route registry is NAV-1's, and NAV-1 is a
 * Wave-2 ticket that has not been built. Today the routes are read from `AppRoutes` in
 * `lib/core/navigation/app_router.dart`, which is the honest interim source. When NAV-1
 * publishes the registry this script re-points at it — the audit mechanism is what FND-4
 * owes, not the registry itself.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"

import { collectDartFiles } from "./design-token-gate.mjs"
import { MOBILE_DIR } from "./lib/gates.mjs"

export const ROUTER_PATH = join(
	MOBILE_DIR,
	"lib",
	"core",
	"navigation",
	"app_router.dart"
)
export const APP_PATH = join(MOBILE_DIR, "lib", "app.dart")
export const EVIDENCE_PATH = join(
	MOBILE_DIR,
	"build",
	"evidence",
	"fnd-4",
	"support-coverage.md"
)

/**
 * Screens are exempt only if the affordance would be actively harmful, and the TOR names
 * no such case — SF-27 lists camera capture, liveness and the video session *as* screens
 * that must carry it. The set is empty on purpose, and a future entry needs a written
 * exemption under DES-04 rather than a line here.
 */
export const EXEMPT_ROUTES = []

/** The routes declared in `AppRoutes`. NAV-1's registry replaces this. */
export function readRoutes(source) {
	const block = /class AppRoutes \{([\s\S]*?)\n\}/.exec(source)
	if (!block) return []
	return [...block[1].matchAll(/static const (\w+)\s*=\s*'([^']+)'/g)].map(
		match => ({ name: match[1], path: match[2] })
	)
}

/**
 * Whether `SupportScope` wraps the router's output rather than sitting inside a screen.
 *
 * `MaterialApp.builder` is the only position above every route, so the check is that the
 * scope appears inside it. Scoped to a window after `builder:` rather than to a balanced
 * expression: a regex cannot parse Dart, and an indentation-sensitive pattern breaks the
 * first time `dart format` changes its mind. The window is generous enough for any
 * plausible builder and short enough that a `SupportScope` mounted elsewhere in the file
 * cannot satisfy it.
 */
export const BUILDER_WINDOW = 400

export function isWrapperMounted(appSource) {
	const index = appSource.indexOf("builder:")
	if (index === -1) return false
	return appSource
		.slice(index, index + BUILDER_WINDOW)
		.includes("SupportScope(")
}

/**
 * Directories that legitimately mention the affordance without being a screen.
 *
 * `lib/core/support/` owns it; `lib/core/l10n/` holds the catalogue, whose generated Dart
 * declares a getter per message — including `supportOpenLabel`. Flagging the catalogue
 * would make the audit fire on the fact that the strings exist.
 */
const NOT_SCREENS = ["lib/core/support/", "lib/core/l10n/", "lib/app.dart"]

/**
 * Screens that define their own support affordance.
 *
 * A screen doing this is not adding coverage; it is adding a second thing to keep in sync,
 * which is the failure mode the route-level wrapper exists to remove. Reading
 * `context.l10n.supportOpenLabel` counts: that is a screen drawing its own help button.
 */
export function findPerScreenAffordances(files) {
	const marker = /supportOpenLabel|SupportSheet\.show|SupportScope\(/
	return files
		.filter(entry => !NOT_SCREENS.some(prefix => entry.path.startsWith(prefix)))
		.filter(entry => marker.test(entry.source))
		.map(entry => entry.path)
}

export function evaluate({ routerSource, appSource, files }) {
	const routes = readRoutes(routerSource)
	const mounted = isWrapperMounted(appSource)
	const perScreen = findPerScreenAffordances(files)

	// Coverage is a consequence of the mounting: if the wrapper is above the Navigator,
	// every route inherits it. Reporting it per route is what makes the evidence table an
	// enumeration rather than a claim.
	const covered = mounted ? routes.filter(r => !EXEMPT_ROUTES.includes(r.name)) : []

	return {
		routes,
		mounted,
		perScreen,
		covered,
		coverage: routes.length === 0 ? 0 : (covered.length / routes.length) * 100,
		clean: mounted && perScreen.length === 0 && routes.length > 0,
	}
}

export function renderEvidence(result) {
	const lines = [
		"# FND-4 — AC-F-06 support-coverage audit",
		"",
		"**Generated by `scripts/mobile/support-coverage.mjs`. Do not edit by hand.**",
		"",
		"SF-27 requires one-tap access to chat support and a telephone hotline from **every**",
		"screen, at 100% coverage including camera capture, liveness and the video session,",
		"verified by screen inventory audit against the FR-NAV-07 registry.",
		"",
		`**Affordance mounted above the Navigator:** ${result.mounted ? "yes" : "**NO**"}`,
		`**Per-screen support affordances (prohibited):** ${result.perScreen.length}`,
		`**Coverage:** ${result.coverage.toFixed(0)}% (${result.covered.length}/${result.routes.length} routes)`,
		"",
		"| Route | Path | Support affordance | How |",
		"|---|---|---|---|",
	]
	for (const route of result.routes) {
		const covered = result.covered.some(r => r.name === route.name)
		lines.push(
			`| \`${route.name}\` | \`${route.path}\` | ${covered ? "Present" : "**MISSING**"} ` +
				`| Inherited from \`SupportScope\` in \`app.dart\` |`
		)
	}
	lines.push(
		"",
		"## Scope of this evidence",
		"",
		"The routes above are those declared in `AppRoutes`. FR-NAV-07's published registry is",
		"**NAV-1's** and NAV-1 is a Wave-2 ticket that has not been built, so this is the honest",
		"interim source: it enumerates what exists today rather than implying a registry that",
		"does not. When NAV-1 publishes, this script re-points at it and the table grows with no",
		"change to the affordance — which is the point of mounting it above the Navigator.",
		"",
		"Coverage is a consequence of where the wrapper is mounted, not of what each screen",
		"remembered to do. That is why the audit verifies rather than enforces (FND-4 technical",
		"note), and why the first two assertions above matter more than the row count.",
		""
	)
	return lines.join("\n")
}

function main() {
	const result = evaluate({
		routerSource: readFileSync(ROUTER_PATH, "utf8"),
		appSource: readFileSync(APP_PATH, "utf8"),
		files: collectDartFiles({ excludeDirs: [] }),
	})

	mkdirSync(dirname(EVIDENCE_PATH), { recursive: true })
	writeFileSync(EVIDENCE_PATH, renderEvidence(result))

	if (!result.clean) {
		console.error("\n✗ AC-F-06 support-coverage audit failed\n")
		if (!result.mounted) {
			console.error(
				"  ✗ SupportScope is not mounted in MaterialApp.builder.\n" +
					"    Coverage is zero: no route inherits the affordance, and every screen still\n" +
					"    compiles. This is the failure the audit exists to catch.\n"
			)
		}
		for (const path of result.perScreen) {
			console.error(
				`  ✗ ${path} defines its own support affordance.\n` +
					"    Per-screen help buttons are prohibited (FND-4 technical note): they look like\n" +
					"    coverage in a screenshot and disappear the moment that screen changes.\n"
			)
		}
		if (result.routes.length === 0) {
			console.error("  ✗ No routes found — the audit has nothing to enumerate.\n")
		}
		process.exit(1)
	}

	console.log(
		`✓ SF-27 / AC-F-06 — support reachable on ${result.coverage.toFixed(0)}% of routes ` +
			`(${result.covered.length}/${result.routes.length}), inherited from one wrapper`
	)
	console.log(`  evidence → ${EVIDENCE_PATH.replace(`${MOBILE_DIR}/`, "")}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
