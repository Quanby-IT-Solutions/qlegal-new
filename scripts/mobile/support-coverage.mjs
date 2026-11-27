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
 * **On the registry.** FR-NAV-07's published route registry landed with NAV-1, and this
 * script now reads it — `lib/core/navigation/route_registry.dart` — rather than scraping
 * `AppRoutes` with a regular expression. The difference is not cosmetic: a scrape sees
 * only a name and a path, so "is this screen covered?" had to be inferred from the wrapper
 * alone. The registry states, per route, whether the shell wraps it at all
 * (`isFullScreen`), which is the fact this audit actually needs — a full-screen route is
 * covered by SupportScope sitting above the router, a tabbed one by the shell, and the
 * evidence table can now say which.
 *
 * `AppRoutes` remains the path constants; the registry is the published list. A route in
 * one and not the other is a finding, and `findRegistryDrift` reports it — that is what
 * stops the registry becoming a stale copy of the router.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"

import { collectDartFiles, stripComments } from "./design-token-gate.mjs"
import { MOBILE_DIR } from "./lib/gates.mjs"

export const ROUTER_PATH = join(
	MOBILE_DIR,
	"lib",
	"core",
	"navigation",
	"app_router.dart"
)
export const REGISTRY_PATH = join(
	MOBILE_DIR,
	"lib",
	"core",
	"navigation",
	"route_registry.dart"
)
export const APP_PATH = join(MOBILE_DIR, "lib", "app.dart")
/** SUP-1's help catalogue, keyed to the same registry this audit reads. */
export const HELP_CATALOGUE_PATH = join(
	MOBILE_DIR,
	"lib",
	"features",
	"help",
	"domain",
	"help_entry.dart"
)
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

/**
 * The path constants declared in `AppRoutes`.
 *
 * Only values that start with `/`. `AppRoutes` also holds non-path constants — the
 * `outcome=pending` query value ONB-10 uses — and counting one as a route would report a
 * permanent phantom gap, which is how a gate teaches people to ignore it.
 */
export function readRoutes(source) {
	const block = /class AppRoutes \{([\s\S]*?)\n\}/.exec(source)
	if (!block) return []
	return [...block[1].matchAll(/static const (\w+)\s*=\s*'([^']+)'/g)]
		.filter(match => match[2].startsWith("/"))
		.map(match => ({ name: match[1], path: match[2] }))
}

/**
 * NAV-1's published registry (FR-NAV-07) — the list this audit enumerates.
 *
 * Parsed rather than imported because this is Node reading Dart. The shape it looks for is
 * the one the registry actually has, and a registry entry missing its `name` or `path`
 * does not parse — which is the same outcome as it not compiling.
 */
export function readRegistry(source) {
	const block = /static const List<AppRoute> routes = <AppRoute>\[([\s\S]*?)\n\s*\];/.exec(
		source
	)
	if (!block) return []
	return [...block[1].matchAll(/AppRoute\(([\s\S]*?)\n\s*\),/g)].map(entry => {
		const body = entry[1]
		const field = pattern => {
			const match = pattern.exec(body)
			return match ? match[1] : undefined
		}
		return {
			name: field(/name:\s*'([^']+)'/),
			path: field(/path:\s*AppRoutes\.(\w+)/),
			helpTopic: field(/helpTopic:\s*'([^']+)'/),
			destination: field(/destination:\s*NavDestination\.(\w+)/) ?? null,
			isFullScreen: /isFullScreen:\s*true/.test(body),
		}
	})
}

/**
 * Paths in `AppRoutes` that the registry never publishes, and vice versa.
 *
 * The registry is only useful while it is complete. A route added to the router and
 * forgotten here would be a screen with no help topic, invisible to SUP-1 and to this
 * audit — the exact failure FR-NAV-07 exists to make impossible.
 */
export function findRegistryDrift(routes, registry) {
	const published = new Set(registry.map(entry => entry.path))
	const declared = new Set(routes.map(route => route.name))
	return {
		unpublished: routes.filter(route => !published.has(route.name)).map(r => r.name),
		orphaned: registry.filter(entry => !declared.has(entry.path)).map(e => e.name),
	}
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
 *
 * Was 400, which NPH-OB-8 outgrew on 2026-09-25: one more wrapper (`LaunchOrbitGate`) put
 * `SupportScope(` at character 394, so its last letters fell outside the window and the
 * audit reported the wrapper missing while it was mounted (MQA gate write-up, 2026-10-22).
 * 800 leaves room for several more gates around the router.
 */
export const BUILDER_WINDOW = 800

/**
 * Registry help topics with no entry in SUP-1's catalogue, and entries no route points at.
 *
 * SUP-1's DoD: *"every screen has a mapped help entry or a filed exemption"*, and its
 * technical note says to key help to **this same registry** so coverage is "checkable rather
 * than assumed". This is that check, and it runs in **both** directions — an orphaned entry
 * is dead help, which drifts just as quietly as a missing one.
 */
export function findHelpDrift(registry, catalogueSource) {
	const topics = new Set(registry.map(entry => entry.helpTopic).filter(Boolean))
	const covered = new Set(
		[...catalogueSource.matchAll(/^\s*'([a-z_]+)':\s*HelpEntry\(/gm)].map(m => m[1])
	)
	const exemptBlock = /static const Map<String, String> exemptions = <String, String>\{([\s\S]*?)\};/.exec(
		catalogueSource
	)
	const exempt = new Set(
		exemptBlock ? [...exemptBlock[1].matchAll(/'([a-z_]+)':/g)].map(m => m[1]) : []
	)
	return {
		uncovered: [...topics].filter(t => !covered.has(t) && !exempt.has(t)).sort(),
		orphaned: [...covered].filter(t => !topics.has(t)).sort(),
		exempt: [...exempt].sort(),
		topics: [...topics].sort(),
	}
}

export function isWrapperMounted(appSource) {
	// **Comments stripped first.** The window exists so a `SupportScope` mentioned far away
	// cannot satisfy the check — but measured against raw source, a paragraph of explanation
	// inside the builder pushes the real mount past 400 characters and the audit reports the
	// wrapper missing when it is right there. A comment must never move a structural check.
	// Found when OPS-1 added its gate to the same builder.
	const source = stripComments(appSource)
	const index = source.indexOf("builder:")
	if (index === -1) return false
	return source.slice(index, index + BUILDER_WINDOW).includes("SupportScope(")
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

export function evaluate({
	routerSource,
	appSource,
	files,
	registrySource = "",
	helpCatalogueSource = "",
}) {
	const routes = readRoutes(routerSource)
	const registry = readRegistry(registrySource)
	const drift = findRegistryDrift(routes, registry)
	const mounted = isWrapperMounted(appSource)
	const perScreen = findPerScreenAffordances(files)
	const help = findHelpDrift(registry, helpCatalogueSource)

	// Coverage is a consequence of the mounting: if the wrapper is above the Navigator,
	// every route inherits it. Reporting it per route is what makes the evidence table an
	// enumeration rather than a claim.
	const covered = mounted ? routes.filter(r => !EXEMPT_ROUTES.includes(r.name)) : []

	return {
		routes,
		registry,
		drift,
		mounted,
		perScreen,
		help,
		covered,
		coverage: routes.length === 0 ? 0 : (covered.length / routes.length) * 100,
		clean:
			mounted &&
			perScreen.length === 0 &&
			routes.length > 0 &&
			drift.unpublished.length === 0 &&
			drift.orphaned.length === 0 &&
			help.uncovered.length === 0 &&
			help.orphaned.length === 0,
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
		`**Registry drift:** ${result.drift.unpublished.length + result.drift.orphaned.length}`,
		"",
		"| Route | Path | Help topic | Support affordance | How |",
		"|---|---|---|---|---|",
	]
	for (const route of result.routes) {
		const covered = result.covered.some(r => r.name === route.name)
		const entry = result.registry.find(e => e.path === route.name)
		const how = entry?.isFullScreen
			? "`SupportScope` above the Navigator"
			: "`SupportScope` above the Navigator, inside `QAppShell`"
		lines.push(
			`| \`${entry?.name ?? route.name}\` | \`${route.path}\` | ` +
				`\`${entry?.helpTopic ?? "**UNPUBLISHED**"}\` | ` +
				`${covered ? "Present" : "**MISSING**"} | ${how} |`
		)
	}
	lines.push(
		"",
		"## Scope of this evidence",
		"",
		"The table is the FR-NAV-07 registry, joined to `AppRoutes` for the paths. NAV-1 published",
		"the registry and this audit now reads it, so the help topic beside each route is the one",
		"SUP-1 will key off rather than a guess. A route in the router but not the registry — or",
		"the reverse — fails this gate as drift, which is what stops the registry decaying into a",
		"stale copy of the router.",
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
		registrySource: readFileSync(REGISTRY_PATH, "utf8"),
		appSource: readFileSync(APP_PATH, "utf8"),
		files: collectDartFiles({ excludeDirs: [] }),
		helpCatalogueSource: readFileSync(HELP_CATALOGUE_PATH, "utf8"),
	})

	mkdirSync(dirname(EVIDENCE_PATH), { recursive: true })
	writeFileSync(EVIDENCE_PATH, renderEvidence(result))

	if (!result.clean) {
		console.error("\n✗ AC-F-06 support-coverage audit failed\n")
		for (const topic of result.help.uncovered) {
			console.error(
				`  ✗ Help topic '${topic}' is published by the route registry but has no\n` +
					`    HelpEntry in HelpCatalogue and no filed exemption (SUP-1 DoD).\n`
			)
		}
		for (const topic of result.help.orphaned) {
			console.error(
				`  ✗ HelpEntry '${topic}' has no route pointing at it — dead help.\n`
			)
		}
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
		for (const name of result.drift.unpublished) {
			console.error(
				`  ✗ AppRoutes.${name} is not in the FR-NAV-07 registry.\n` +
					"    A route the registry does not publish is a screen with no help topic —\n" +
					"    invisible to SUP-1 and to this audit, which is what FR-NAV-07 prevents.\n"
			)
		}
		for (const name of result.drift.orphaned) {
			console.error(
				`  ✗ The registry publishes '${name}', which AppRoutes no longer declares.\n` +
					"    A registry that outlives its routes is a stale copy of the router.\n"
			)
		}
		if (result.routes.length === 0) {
			console.error("  ✗ No routes found — the audit has nothing to enumerate.\n")
		}
		process.exit(1)
	}

	console.log(
		`✓ SF-27 / AC-F-06 — support reachable on ${result.coverage.toFixed(0)}% of routes ` +
			`(${result.covered.length}/${result.routes.length}), inherited from one wrapper; ` +
			`FR-NAV-07 registry in step (${result.registry.length} published, 0 drift)`
	)
	console.log(
		`  SUP-1 — ${result.help.topics.length} help topic(s), all mapped ` +
			`(${result.help.exempt.length} exempt, 0 orphaned)`
	)
	console.log(`  evidence → ${EVIDENCE_PATH.replace(`${MOBILE_DIR}/`, "")}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
