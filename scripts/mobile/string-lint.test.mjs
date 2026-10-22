/**
 * Self-tests for the NFR-LOC-01 hard-coded-string gate and the SF-16 pseudo-localiser.
 *
 * NFR-LOC-01's whole value is that it holds *before* the first screen is written. A lint
 * that silently matches nothing would look identical to a clean repository on the day the
 * first screen lands, which is the one day it has to work.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import {
	buildPseudoArb,
	icuRuns,
	EXPANSION,
	pseudoLocalise,
	splitOnPlaceholders,
	TEMPLATE_ARB,
} from "./pseudo-localise.mjs"
import {
	blankComments,
	collectDartFiles,
	evaluate,
	exemptLines,
	isDisplayText,
	looksLikeProse,
	scan,
	STRING_BASELINE_PATH,
	tokenizeStrings,
} from "./string-lint.mjs"
import { checkPseudo, checkUntranslated } from "./l10n-gate.mjs"
import {
	GRADE_CEILING,
	gradeLevel,
	report,
	sentences,
	syllables,
} from "./readability-gate.mjs"
import { findHelpDrift } from "./support-coverage.mjs"

const file = (path, source) => [{ path, source }]

// ── The lint ────────────────────────────────────────────────────────────────

test("a literal inside Text is a violation", () => {
	const found = scan(file("lib/x.dart", "const Text('Welcome back'),"))
	assert.equal(found.length, 1)
	assert.equal(found[0].code, "text-literal")
	assert.equal(found[0].snippet, "Welcome back")
})

test("double quotes and SelectableText are caught too", () => {
	assert.equal(scan(file("lib/x.dart", 'Text("Welcome back")')).length, 1)
	assert.equal(scan(file("lib/x.dart", "SelectableText('Reference')")).length, 1)
})

test("a literal in a display argument is a violation", () => {
	for (const source of [
		"label: 'Continue',",
		"hintText: 'Enter your email address',",
		"semanticLabel: 'Authorization Letter',",
		"confirmLabel: 'Delete document',",
		"disabledReason: 'Enter your email first.',",
	]) {
		const found = scan(file("lib/x.dart", source))
		assert.equal(found.length, 1, `expected a violation for: ${source}`)
		assert.equal(found[0].code, "display-parameter-literal")
	}
})

test("a catalogue lookup is not a violation", () => {
	const source =
		"Text(context.l10n.onbWelcomeAction), label: context.l10n.commonContinue,"
	assert.equal(scan(file("lib/x.dart", source)).length, 0)
})

test("identifiers that merely happen to be strings are not display text", () => {
	// Flagging these is how a gate earns a reputation for crying wolf.
	const source =
		"routeName: 'home', fontFamily: 'Roboto', channelKey: 'basic_channel', " +
		"Key('q-signature-canvas'), path: '/login',"
	assert.equal(scan(file("lib/x.dart", source)).length, 0)
})

test("punctuation-only literals are not copy", () => {
	assert.equal(isDisplayText("·"), false)
	assert.equal(isDisplayText("%"), false)
	assert.equal(isDisplayText("₱"), false)
	assert.equal(isDisplayText("Aug"), true)
	assert.equal(scan(file("lib/x.dart", "Text(' · ')")).length, 0)
})

test("a string quoted in a comment is not a violation", () => {
	const source = "// never write Text('Welcome back') in a screen\nfinal x = 1;"
	assert.equal(scan(file("lib/x.dart", source)).length, 0)
})

test("the catalogue directory is excluded from the sweep", () => {
	const paths = collectDartFiles().map(entry => entry.path)
	assert.ok(paths.length > 0)
	assert.ok(!paths.some(path => path.startsWith("lib/core/l10n/")))
})

test("the theme directory IS swept — it is exempt from the colour rule, not this one", () => {
	const paths = collectDartFiles().map(entry => entry.path)
	assert.ok(paths.some(path => path.startsWith("lib/core/theme/")))
})

test("a violation in a file with no allowance fails the gate", () => {
	const result = evaluate({
		files: file("lib/features/onboarding/welcome_screen.dart", "Text('Welcome')"),
		baseline: { entries: {} },
	})
	assert.equal(result.clean, false)
	assert.equal(result.introduced.length, 1)
})

test("an allowance permits its recorded count and no more", () => {
	assert.equal(
		evaluate({
			files: file("lib/x.dart", "Text('a word')"),
			baseline: { entries: { "lib/x.dart": 1 } },
		}).clean,
		true
	)
	assert.equal(
		evaluate({
			files: file("lib/x.dart", "Text('a word') Text('another')"),
			baseline: { entries: { "lib/x.dart": 1 } },
		}).clean,
		false
	)
})

test("a shrinking allowance is reported so the baseline can be tightened", () => {
	const result = evaluate({
		files: file("lib/x.dart", "final x = 1;"),
		baseline: { entries: { "lib/x.dart": 4 } },
	})
	assert.equal(result.clean, true)
	assert.equal(result.resolved.length, 1)
})

test("the shared spine holds no allowance at all", () => {
	// The claim LOC-1 is actually making: FND-1's components and the localisation
	// architecture itself contain zero embedded display strings, so the baseline is
	// entirely template screens that NAV-1 removes.
	const baseline = JSON.parse(readFileSync(STRING_BASELINE_PATH, "utf8"))
	const spine = Object.keys(baseline.entries).filter(path =>
		/^lib\/(core\/(l10n|theme|navigation)|shared\/widgets)\//.test(path)
	)
	assert.deepEqual(spine, [])
})

// ── The prose-literal rule (PAL-131) ───────────────────────────────────────

const prose = source => scan(file("lib/features/x/screen.dart", source))
const proseHits = source => prose(source).filter(v => v.code === "prose-literal")

test("PAL-131: a validator return string is caught", () => {
	const found = proseHits("validator: (v) => v == null || v.isEmpty ? 'Enter a reason' : null,")
	assert.deepEqual(
		found.map(v => v.snippet),
		["Enter a reason"]
	)
	const block = proseHits("validator: (v) {\n  if (v == null) return 'Select a reason';\n  return null;\n},")
	assert.equal(block.length, 1)
})

test("PAL-131: a map value is caught, the wire key beside it is not", () => {
	const found = proseHits("const m = {'scheduledAt': 'Scheduled', 'updatedAt': 'Updated'};")
	assert.deepEqual(
		found.map(v => v.snippet),
		["Scheduled", "Updated"]
	)
})

test("PAL-131: a helper-call string argument is caught", () => {
	assert.equal(proseHits("_say('Appointment confirmed.');").length, 1)
	assert.equal(proseHits("_tile('Upcoming sessions', Icons.event, []);").length, 1)
	assert.equal(proseHits("return const ChartEmpty('No quoted earnings yet');").length, 1)
})

test("PAL-131: ternary branches and switch arms inside Text are caught", () => {
	const ternary = proseHits("Text(tab == 1 ? 'Filter uploads' : 'Filter sessions'),")
	assert.deepEqual(
		ternary.map(v => v.snippet),
		["Filter uploads", "Filter sessions"]
	)
	const arm = proseHits("final s = switch (k) { 'a' => 'Client', _ => 'Schedule' };")
	assert.deepEqual(
		arm.map(v => v.snippet),
		["Client", "Schedule"]
	)
})

test("PAL-131: copy inside an interpolation is caught as its own literal", () => {
	const found = proseHits("final s = 'Quote accepted${ok ? ' and payment confirmed' : ''}.';")
	assert.ok(found.some(v => v.snippet === " and payment confirmed"))
	assert.ok(found.some(v => v.snippet.startsWith("Quote accepted")))
})

test("PAL-131: keys, routes, ids, formats, logs and thrown errors are not copy", () => {
	for (const source of [
		"final id = row.text('approvedAppointmentId');",
		"final k = data['childAppointmentIds'];",
		"if (status == 'in_session') {}",
		"context.push('/sessions/lobby');",
		"final p = '${ApiConstants.versionedUrl}/signed/ctc/$id';",
		"DateFormat('MMM d, yyyy · h:mm a').format(d);",
		"Key('q-signature-canvas');",
		"debugPrint('Failed to refresh the roster');",
		"throw StateError('The lobby has no room id');",
		"if (message.contains('rate limit')) {}",
		"headers: {'Authorization': 'Bearer $token'},",
		"fontFamily: 'Montserrat',",
		"const AssetImage('assets/brand/qee/qee-wave.json');",
		"assert(x > 0, 'x must be positive');",
	]) {
		assert.deepEqual(proseHits(source), [], `expected no violation for: ${source}`)
	}
})

test("PAL-131: an l10n lookup is not a violation", () => {
	const source =
		"validator: (v) => v == null ? context.l10n.enpApptsSelectAReason : null,\n" +
		"_say(context.l10n.enpApptsAppointmentConfirmed);"
	assert.deepEqual(proseHits(source), [])
})

test("PAL-131: comments and the exempt block are skipped, a bare literal is not", () => {
	assert.deepEqual(proseHits("// _say('Appointment confirmed.');"), [])
	assert.deepEqual(proseHits("/* final s = 'Client'; */"), [])
	const exempt =
		"// l10n-exempt-start: wire values mirrored from web\n" +
		"const types = <String>['Affidavit of Loss', 'Deed of Donation'];\n" +
		"// l10n-exempt-end\n" +
		"final s = 'Affidavit of Loss';"
	const found = proseHits(exempt)
	assert.equal(found.length, 1)
	assert.equal(found[0].line, 4)
})

test("PAL-131: an exempt block needs a reason", () => {
	assert.equal(exemptLines("// l10n-exempt-start:\nfinal a = 1;\n// l10n-exempt-end").size, 0)
})

test("PAL-131: generated content files are not swept", () => {
	const source = "// GENERATED FILE — DO NOT EDIT BY HAND.\nconst a = <String>['Enrollment', 'Mobile app'];"
	assert.deepEqual(proseHits(source), [])
})

test("PAL-131: looksLikeProse separates copy from identifiers", () => {
	for (const copy of ["Client", "Approving…", "Enter a reason", "and paid", "Oath / Affirmation"])
		assert.equal(looksLikeProse(copy), true, copy)
	for (const other of ["pending", "quote_sent", "approvedPath", "MMM d", "/a/b", "QL20", "GET"])
		assert.equal(looksLikeProse(other), false, other)
})

test("PAL-131: the tokenizer finds a literal nested in an interpolation", () => {
	const tokens = tokenizeStrings("final s = 'a${b ? 'x y' : 'z'}c';")
	assert.deepEqual(
		tokens.map(t => [t.depth, t.value]),
		[
			[1, "x y"],
			[1, "z"],
			[0, "a${b ? 'x y' : 'z'}c"],
		]
	)
})

test("PAL-131: blankComments keeps offsets and leaves a // inside a string alone", () => {
	const source = "final u = 'https://x.y'; // note\n/* a\nb */ final v = 1;"
	const blank = blankComments(source)
	assert.equal(blank.length, source.length)
	assert.equal(blank.split("\n").length, source.split("\n").length)
	assert.ok(blank.includes("https://x.y"))
	assert.ok(!blank.includes("note"))
})

test("PAL-131: the ENP screens hold no prose literal", () => {
	const enp = collectDartFiles().filter(entry =>
		/^lib\/features\/enp\/presentation\//.test(entry.path)
	)
	assert.ok(enp.length >= 6)
	assert.deepEqual(scan(enp), [])
})

// ── The pseudo-localiser ────────────────────────────────────────────────────

test("placeholders survive pseudo-localisation", () => {
	const out = pseudoLocalise("We sent a verification link to {email}")
	assert.ok(out.includes("{email}"), out)
	assert.ok(!out.includes("{éɱáîļ}"), out)
})

test("ICU placeholders are split out, not transformed", () => {
	assert.deepEqual(splitOnPlaceholders("Step {current} of {total}"), [
		"Step ",
		"{current}",
		" of ",
		"{total}",
		"",
	])
})

test("a message expands by at least the stated allowance", () => {
	const source = "Verify your identity"
	const out = pseudoLocalise(source)
	// The guillemets are two characters and are not part of the length allowance.
	const inner = out.slice(1, -1)
	assert.ok(
		inner.length >= Math.ceil(source.length * EXPANSION),
		`${inner.length} < ${Math.ceil(source.length * EXPANSION)}`
	)
})

test("a message with a placeholder still expands", () => {
	// The regression that made `Step {current} of {total}` come back unpadded: the
	// trailing text run was empty, so there was nowhere to put the padding.
	const out = pseudoLocalise("Step {current} of {total}")
	assert.ok(out.length > "«Step {current} of {total}»".length, out)
})

test("a message that is only a placeholder is left alone", () => {
	// `supportCallNumber` is `{number}` — wrapping it would put guillemets into a phone
	// number, and the hotline value is Client-owned (open item #9) anyway.
	assert.equal(pseudoLocalise("{number}"), "{number}")
})

test("accents are applied so an untranslated string is obvious", () => {
	assert.ok(pseudoLocalise("Continue").includes("Çôñţîñûé"))
})

test("emoji pass through unharmed", () => {
	assert.ok(pseudoLocalise("You're all set! 🎉").includes("🎉"))
})

test("every message in the catalogue gets a pseudo counterpart", () => {
	const template = JSON.parse(readFileSync(TEMPLATE_ARB, "utf8"))
	const pseudo = buildPseudoArb(template)
	const keys = Object.keys(template).filter(key => !key.startsWith("@"))
	assert.ok(keys.length > 0)
	for (const key of keys) {
		assert.ok(key in pseudo, `${key} has no pseudo-localised form`)
	}
	assert.equal(pseudo["@@locale"], "en_XA")
})

test("the committed pseudo-locale is current, and nothing is untranslated", () => {
	assert.equal(checkPseudo().ok, true)
	assert.equal(checkUntranslated().ok, true)
})

// ── The catalogue's own rules ───────────────────────────────────────────────

test("every message carries a description naming its provenance", () => {
	// DES-31 requires a single version-controlled deck "covering every string"; a key with
	// no description is a key nobody can translate or trace back to an annex screen.
	const template = JSON.parse(readFileSync(TEMPLATE_ARB, "utf8"))
	const missing = Object.keys(template)
		.filter(key => !key.startsWith("@"))
		.filter(key => !template[`@${key}`]?.description)
	assert.deepEqual(missing, [])
})

test("the catalogue holds no Client-owned unconfirmed value", () => {
	// Open item #9: the hotline number and hours are Client-owned and unconfirmed, and the
	// annex shows placeholders. They are parameters in the catalogue, never baked in.
	const template = JSON.parse(readFileSync(TEMPLATE_ARB, "utf8"))
	assert.equal(template.supportCallNumber, "{number}")
	assert.equal(template.supportCallHours, "{hours}")
	const values = Object.entries(template)
		.filter(([key]) => !key.startsWith("@"))
		.map(([, value]) => value)
		.join("\n")
	assert.ok(!/\(02\)\s*\d/.test(values), "a hotline number was baked into the catalogue")
})

test("the gates are wired into the mobile verify chain", () => {
	const pkg = JSON.parse(
		readFileSync(new URL("../../apps/mobile/package.json", import.meta.url), "utf8")
	)
	for (const script of ["gate:strings", "gate:l10n", "l10n:pseudo"]) {
		assert.ok(pkg.scripts[script], `${script} script missing`)
	}
	assert.ok(pkg.scripts.verify.includes("gate:strings"))
	assert.ok(pkg.scripts.verify.includes("gate:l10n"))
})

// ── The AC-A-01 evidence gate ───────────────────────────────────────────────

test("the evidence gate reports a screen missing a scale", async () => {
	const { findIncompleteScreens, evaluate } = await import("./evidence-gate.mjs")

	const partial = [
		{ ticket: "onb-1", screen: "welcome", scale: "100", modified: 10 },
		{ ticket: "onb-1", screen: "welcome", scale: "150", modified: 10 },
	]
	assert.deepEqual(findIncompleteScreens(partial), [
		{ screen: "onb-1/welcome", missing: ["200"] },
	])
	assert.equal(evaluate({ evidence: partial, sourceChangedAt: 0 }).clean, false)
})

test("the evidence gate accepts a complete set", async () => {
	const { evaluate } = await import("./evidence-gate.mjs")

	const complete = ["100", "150", "200"].map(scale => ({
		ticket: "onb-1",
		screen: "welcome",
		scale,
		modified: 10,
	}))
	assert.equal(evaluate({ evidence: complete, sourceChangedAt: 0 }).clean, true)
})

test("a greyscale capture is not mistaken for a missing scale", async () => {
	const { findIncompleteScreens } = await import("./evidence-gate.mjs")

	const withGreyscale = [
		...["100", "150", "200"].map(scale => ({
			ticket: "fnd-1",
			screen: "status",
			scale,
			modified: 10,
		})),
		{ ticket: "fnd-1", screen: "status", scale: "greyscale", modified: 10 },
	]
	assert.deepEqual(findIncompleteScreens(withGreyscale), [])
})

test("the evidence gate rejects an empty pack and a stale one", async () => {
	const { evaluate } = await import("./evidence-gate.mjs")

	assert.equal(evaluate({ evidence: [], sourceChangedAt: 0 }).empty, true)

	const stale = ["100", "150", "200"].map(scale => ({
		ticket: "onb-1",
		screen: "welcome",
		scale,
		modified: 1,
	}))
	// Source changed after the images were written: the pack describes an older build.
	assert.equal(evaluate({ evidence: stale, sourceChangedAt: 99 }).clean, false)
})

test("the real pack is complete and current", async () => {
	const { collectEvidence, evaluate, newestSourceChange } = await import(
		"./evidence-gate.mjs"
	)
	const result = evaluate({
		evidence: collectEvidence(),
		sourceChangedAt: newestSourceChange(),
	})
	// Skipped when the tests have not been run in this working tree — the gate itself
	// fails loudly in that case, and this suite should not depend on run order.
	if (result.empty) return
	assert.deepEqual(result.incomplete, [])
})

// ── The SF-30 accessibility lint ────────────────────────────────────────────

test("an unclassified image is a violation, a classified one is not", async () => {
	const { scan } = await import("./a11y-lint.mjs")

	assert.equal(scan([{ path: "lib/x.dart", source: "Image.asset('qee.png')" }]).length, 1)
	assert.equal(
		scan([
			{ path: "lib/x.dart", source: "Image.asset('qee.png', excludeFromSemantics: true)" },
		]).length,
		0
	)
	assert.equal(
		scan([
			{ path: "lib/x.dart", source: "Image.asset('id.png', semanticLabel: 'Your ID')" },
		]).length,
		0
	)
})

test("an IconButton without a tooltip is a violation", async () => {
	const { scan } = await import("./a11y-lint.mjs")

	const found = scan([
		{ path: "lib/x.dart", source: "IconButton(icon: Icon(Icons.close), onPressed: pop)" },
	])
	assert.equal(found.length, 1)
	assert.equal(found[0].code, "untooltipped-icon-button")
	assert.equal(
		scan([
			{
				path: "lib/x.dart",
				source: "IconButton(tooltip: 'Close', icon: Icon(Icons.close), onPressed: pop)",
			},
		]).length,
		0
	)
})

test("a tappable region with no Semantics anywhere in its file is a violation", async () => {
	const { findUnlabelledTapRegions } = await import("./a11y-lint.mjs")

	assert.equal(
		findUnlabelledTapRegions("lib/x.dart", "GestureDetector(onTap: go, child: box)").length,
		1
	)
	// A Semantics elsewhere in the same file is the common correct pattern.
	assert.equal(
		findUnlabelledTapRegions(
			"lib/x.dart",
			"Semantics(button: true, label: l, child: GestureDetector(onTap: go, child: box))"
		).length,
		0
	)
	// A drag-only detector is not a control a screen reader activates — the signature pad.
	assert.equal(
		findUnlabelledTapRegions("lib/x.dart", "GestureDetector(onPanStart: begin)").length,
		0
	)
})

test("the deprecated announcement API is flagged", async () => {
	const { scan } = await import("./a11y-lint.mjs")

	const found = scan([
		{ path: "lib/x.dart", source: "SemanticsService.announce(msg, dir);" },
	])
	assert.equal(found.length, 1)
	assert.equal(found[0].code, "deprecated-announce")
})

test("the a11y primitives directory is exempt from its own rules", async () => {
	const { collectDartFiles } = await import("./a11y-lint.mjs")
	const paths = collectDartFiles().map(entry => entry.path)
	assert.ok(paths.length > 0)
	assert.ok(!paths.some(path => path.startsWith("lib/core/a11y/")))
})

test("the a11y baseline holds no allowance for the shared spine", async () => {
	const { A11Y_BASELINE_PATH } = await import("./a11y-lint.mjs")
	const baseline = JSON.parse(readFileSync(A11Y_BASELINE_PATH, "utf8"))
	const spine = Object.keys(baseline.entries).filter(key =>
		/\|lib\/(core|shared\/widgets)\//.test(key)
	)
	assert.deepEqual(spine, [])
})

test("the a11y gate is wired into the mobile verify chain", () => {
	const pkg = JSON.parse(
		readFileSync(new URL("../../apps/mobile/package.json", import.meta.url), "utf8")
	)
	assert.ok(pkg.scripts["gate:a11y"])
	assert.ok(pkg.scripts.verify.includes("gate:a11y"))
})

// ── The AC-F-06 support-coverage audit ──────────────────────────────────────

test("the audit reads the declared routes", async () => {
	const { readRoutes } = await import("./support-coverage.mjs")

	const routes = readRoutes(
		"class AppRoutes {\n  static const login = '/login';\n  static const home = '/';\n}"
	)
	assert.deepEqual(routes, [
		{ name: "login", path: "/login" },
		{ name: "home", path: "/" },
	])
})

test("an unmounted wrapper is caught — coverage would be zero while everything compiles", async () => {
	const { isWrapperMounted, evaluate } = await import("./support-coverage.mjs")

	const withoutScope =
		"builder: (BuildContext context, Widget? child) => TextScaleScope(\n" +
		"          child: child ?? const SizedBox.shrink(),\n        ),"
	assert.equal(isWrapperMounted(withoutScope), false)

	const result = evaluate({
		routerSource: "class AppRoutes {\n  static const home = '/';\n}",
		appSource: withoutScope,
		files: [],
	})
	assert.equal(result.clean, false)
	assert.equal(result.coverage, 0)
})

/** A registry publishing exactly the two routes the router below declares. */
const TWO_ROUTE_REGISTRY = `static const List<AppRoute> routes = <AppRoute>[
    AppRoute(
      name: 'sign_in',
      path: AppRoutes.login,
      gate: RouteGate.open,
      helpTopic: 'signing_in',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'home',
      path: AppRoutes.home,
      gate: RouteGate.session,
      helpTopic: 'home',
      destination: NavDestination.home,
    ),
  ];`

const TWO_ROUTE_ROUTER =
	"class AppRoutes {\n  static const login = '/login';\n  static const home = '/';\n}"

const MOUNTED_APP =
	"builder: (BuildContext context, Widget? child) => TextScaleScope(\n" +
	"          child: SupportScope(child: child ?? const SizedBox.shrink()),\n        ),"

// SUP-1 keys help to the same registry, so a fixture registry needs a fixture catalogue —
// without one both topics are genuinely uncovered, which is the gate working.
const TWO_TOPIC_CATALOGUE = `static const Map<String, String> exemptions = <String, String>{};
    'signing_in': HelpEntry(
    'home': HelpEntry(
`

test("a mounted wrapper covers every route", async () => {
	const { evaluate } = await import("./support-coverage.mjs")

	const result = evaluate({
		routerSource: TWO_ROUTE_ROUTER,
		registrySource: TWO_ROUTE_REGISTRY,
		appSource: MOUNTED_APP,
		files: [],
		helpCatalogueSource: TWO_TOPIC_CATALOGUE,
	})
	assert.equal(result.mounted, true)
	assert.equal(result.coverage, 100)
	assert.equal(result.clean, true)
	assert.deepEqual(result.help.uncovered, [])
})

test("NAV-1 / FR-NAV-07 — the registry is read, with its help topics", async () => {
	const { readRegistry } = await import("./support-coverage.mjs")

	const registry = readRegistry(TWO_ROUTE_REGISTRY)
	assert.equal(registry.length, 2)
	assert.deepEqual(registry[0], {
		name: "sign_in",
		path: "login",
		helpTopic: "signing_in",
		destination: null,
		isFullScreen: true,
	})
	assert.equal(registry[1].destination, "home")
	assert.equal(registry[1].isFullScreen, false)
})

test("NAV-1 / FR-NAV-07 — a route the registry does not publish is drift", async () => {
	const { evaluate } = await import("./support-coverage.mjs")

	const result = evaluate({
		routerSource:
			TWO_ROUTE_ROUTER.replace("\n}", "\n  static const help = '/help';\n}"),
		registrySource: TWO_ROUTE_REGISTRY,
		appSource: MOUNTED_APP,
		files: [],
	})
	// A screen with no help topic is invisible to SUP-1 and to this audit — the exact
	// failure FR-NAV-07 exists to make impossible.
	assert.deepEqual(result.drift.unpublished, ["help"])
	assert.equal(result.clean, false)
})

test("NAV-1 / FR-NAV-07 — a registry entry with no route is drift too", async () => {
	const { evaluate } = await import("./support-coverage.mjs")

	const result = evaluate({
		routerSource: "class AppRoutes {\n  static const home = '/';\n}",
		registrySource: TWO_ROUTE_REGISTRY,
		appSource: MOUNTED_APP,
		files: [],
	})
	assert.deepEqual(result.drift.orphaned, ["sign_in"])
	assert.equal(result.clean, false)
})

test("non-path constants in AppRoutes are not routes", async () => {
	const { readRoutes } = await import("./support-coverage.mjs")

	// ONB-10 keeps `outcome=pending` here. Counting it would report a permanent phantom
	// gap, which is how a gate teaches people to ignore it.
	const routes = readRoutes(
		"class AppRoutes {\n  static const home = '/';\n" +
			"  static const pendingReviewOutcome = 'pending';\n}"
	)
	assert.deepEqual(routes.map(r => r.name), ["home"])
})

test("a screen with its own help button is caught", async () => {
	const { findPerScreenAffordances } = await import("./support-coverage.mjs")

	// Per-screen affordances look like coverage in a screenshot and vanish the moment
	// that screen changes — the failure the route-level wrapper exists to remove.
	assert.deepEqual(
		findPerScreenAffordances([
			{
				path: "lib/features/onboarding/welcome_screen.dart",
				source: "QButton.primary(label: context.l10n.supportOpenLabel, ...)",
			},
		]),
		["lib/features/onboarding/welcome_screen.dart"]
	)
})

test("the catalogue and the support module itself are not screens", async () => {
	const { findPerScreenAffordances } = await import("./support-coverage.mjs")

	// The generated localisations declare a getter per message, including
	// `supportOpenLabel`. Flagging them would fire on the strings existing.
	assert.deepEqual(
		findPerScreenAffordances([
			{
				path: "lib/core/l10n/generated/app_localizations.dart",
				source: "String get supportOpenLabel;",
			},
			{ path: "lib/core/support/support_scope.dart", source: "SupportScope(" },
			{ path: "lib/app.dart", source: "SupportScope(child: child)" },
		]),
		[]
	)
})

test("no route is exempt from the affordance", async () => {
	const { EXEMPT_ROUTES } = await import("./support-coverage.mjs")

	// SF-27 lists camera capture, liveness and the video session *as* screens that must
	// carry it. An entry here needs a written DES-04 exemption, not a code change.
	assert.deepEqual(EXEMPT_ROUTES, [])
})

test("the real repository passes the audit", async () => {
	const { readFileSync: read } = await import("node:fs")
	const { evaluate, ROUTER_PATH, APP_PATH } = await import("./support-coverage.mjs")
	const { collectDartFiles: collect } = await import("./design-token-gate.mjs")

	const result = evaluate({
		routerSource: read(ROUTER_PATH, "utf8"),
		appSource: read(APP_PATH, "utf8"),
		files: collect({ excludeDirs: [] }),
	})
	assert.equal(result.mounted, true, "SupportScope must wrap MaterialApp.builder")
	assert.deepEqual(result.perScreen, [])
	assert.equal(result.coverage, 100)
})

test("the support audit is wired into the mobile verify chain", () => {
	const pkg = JSON.parse(
		readFileSync(new URL("../../apps/mobile/package.json", import.meta.url), "utf8")
	)
	assert.ok(pkg.scripts["gate:support"])
	assert.ok(pkg.scripts.verify.includes("gate:support"))
})

test("letters that come from an interpolation are not hard-coded copy", async () => {
	const { isDisplayText, scan } = await import("./string-lint.mjs")

	// Composing two catalogue strings with a separator is legitimate, and screens need it
	// to build semantic labels. The only literal part is the punctuation.
	assert.equal(isDisplayText('${context.l10n.chatTitle}. '), false)
	assert.equal(isDisplayText("$name — $role"), false)
	// But real copy around an interpolation is still copy.
	assert.equal(isDisplayText('Hello ${name}'), true)
	assert.equal(
		scan([
			{
				path: "lib/x.dart",
				source: 'semanticLabel: "${context.l10n.a}. ${context.l10n.b}",',
			},
		]).length,
		0
	)
	assert.equal(
		scan([{ path: "lib/x.dart", source: 'Text("Welcome, ${name}")' }]).length,
		1
	)
})

test("NFR-LOC-01 — two catalogue messages joined by a newline are not copy", () => {
	// Found by ONB-1: the source of a newline contains the letter "n", so a string that
	// was nothing but two correctly-externalised messages read as hard-coded copy.
	assert.equal(isDisplayText("${l10n.intro}\\n\\n${l10n.reassurance}"), false)
})

test("NFR-LOC-01 — a bare escape sequence is not copy", () => {
	for (const value of ["\\n", "\\t", "\\r\\n", "\\u{1F44B}", "\\x20"]) {
		assert.equal(isDisplayText(value), false, value)
	}
})

test("NFR-LOC-01 — real copy beside an escape or interpolation is still caught", () => {
	assert.equal(isDisplayText("${count} documents ready"), true)
	assert.equal(isDisplayText("Hello\\n\\nthere"), true)
})


// SF-16 — ICU plural and select survive pseudo-localisation.
	// DOC-1's first plural produced `ICU Lexing Error: Unexpected character`, because the
	// accenting reached the `plural,` keyword and the `=0` selectors. The splitter's own
	// comment had claimed it handled "the plural/select syntax around them".
test("SF-16 — keeps the header, the selectors and the nested argument intact", () => {
		const out = pseudoLocalise(
			"{count, plural, =0{No pages yet} =1{1 page} other{{count} pages}}"
		)
		assert.match(out, /\{count, plural, /, "the header is structure, not display text")
		assert.match(out, /=0\{/, "selectors are structure")
		assert.match(out, /other\{\{count\} /, "a nested argument inside a body survives")
		assert.doesNotMatch(out, /pļûřáļ/, "the keyword must never be accented")
	})

test("SF-16 — still accents and expands the words inside each body", () => {
		const out = pseudoLocalise("{n, plural, one{page} other{pages}}")
		assert.match(out, /páğé/)
		assert.ok(out.length > "{n, plural, one{page} other{pages}}".length)
	})

test("SF-16 — a flat placeholder is unchanged, as before", () => {
		assert.match(pseudoLocalise("Step {current} of {total}"), /\{current\} .*\{total\}/)
	})

test("SF-16 — classifies runs as text or structure", () => {
		const runs = icuRuns("Hi {name}, you have {n, plural, other{{n} items}}")
		const structure = runs.filter(([isText]) => !isText).map(([, run]) => run)
		assert.ok(structure.includes("{name}"))
		assert.ok(structure.some(run => run.startsWith("{n, plural,")))
	})

test("SF-16 — an unbalanced brace is copied rather than guessed at", () => {
		// A malformed catalogue entry is a bug to find, not one to hide by mangling.
		assert.ok(pseudoLocalise("Broken {oops").includes("{oops"))
	})

test("SF-30 — a nested call in an image's arguments does not hide its classification", async () => {
	const { scan } = await import("./a11y-lint.mjs")

	// The rule used a non-greedy paren match and stopped at the `)` closing `File(path)`,
	// so a correctly classified image was reported as unclassified with no way to satisfy
	// the rule. DOC-1 found it.
	assert.deepEqual(
		scan([
			{
				path: "lib/x.dart",
				source:
					"Image.file(File(path), fit: BoxFit.cover, excludeFromSemantics: true)",
			},
		]).filter(v => v.code === "unclassified-image"),
		[]
	)
})

test("SF-30 — an unclassified image is still caught, nesting or not", async () => {
	const { scan } = await import("./a11y-lint.mjs")

	const found = scan([
		{ path: "lib/x.dart", source: "Image.file(File(path), fit: BoxFit.cover)" },
	]).filter(v => v.code === "unclassified-image")
	assert.equal(found.length, 1)
})

test("SF-30 — argumentsOf walks to the matching paren", async () => {
	const { argumentsOf } = await import("./a11y-lint.mjs")

	assert.equal(argumentsOf("f(a, g(b), c)", 1), "a, g(b), c")
	// Unbalanced input returns the remainder rather than throwing: a malformed file is a
	// compile error to find, and over-reporting here fails safe.
	assert.equal(argumentsOf("f(a, g(b)", 1), "a, g(b)")
})

test("SF-30 — a lambda in an IconButton's arguments does not hide its tooltip", async () => {
	const { scan } = await import("./a11y-lint.mjs")

	// The same nested-paren bug as the image rule, found again by REQ-1: the match stopped
	// at the `)` closing `remove(x)` and reported a tooltipped button as untooltipped.
	assert.deepEqual(
		scan([
			{
				path: "lib/x.dart",
				source: "IconButton(onPressed: () => remove(x), icon: Icon(a), tooltip: t)",
			},
		]).filter(v => v.code === "untooltipped-icon-button"),
		[]
	)
})

test("SF-30 — an untooltipped IconButton is still caught, and so are its variants", async () => {
	const { scan } = await import("./a11y-lint.mjs")

	assert.equal(
		scan([
			{ path: "lib/x.dart", source: "IconButton(onPressed: f, icon: Icon(a))" },
		]).filter(v => v.code === "untooltipped-icon-button").length,
		1
	)
	assert.equal(
		scan([
			{ path: "lib/x.dart", source: "IconButton.filledTonal(onPressed: f, icon: Icon(a))" },
		]).filter(v => v.code === "untooltipped-icon-button").length,
		1,
		"the named constructors are the same control"
	)
})

test("SUP-1 — SF-15: the readability report — grades a plain sentence within the Grade 5–6 band", () => {
	// "You take a photo of your ID. We check it. Then a notary meets you by video."
	const grade = gradeLevel(
		"You take a photo of your ID. We check it. Then a notary meets you by video."
	)
	assert.ok(grade < GRADE_CEILING, `expected under ${GRADE_CEILING}, got ${grade}`)
})

test("SUP-1 — SF-15: the readability report — catches the sentence that grew two subordinate clauses", () => {
	// The regression this gate exists for: a well-meaning sentence after review.
	const grade = gradeLevel(
		"Notwithstanding the aforementioned identification requirements, the notarial " +
			"officer retains discretionary authority to decline the acknowledgement where " +
			"documentary irregularities are subsequently identified during examination."
	)
	assert.ok(grade > GRADE_CEILING, `expected over ${GRADE_CEILING}, got ${grade}`)
})

test("SUP-1 — SF-15: the readability report — does not grade headings, because the formula is nonsense on a label", () => {
	// "Settings" scores Grade 8.4 as a one-word sentence. Excluding it is not a dodge:
	// the exclusion is a word count, so a failing sentence cannot hide behind it.
	const { rows, short } = report({
		helpTopicSettingsTitle: "Settings",
		helpFaqLegalQuestion: "Is online notarization legal?",
		helpTopicHomeBody:
			"Home shows what you have going on. Start a new one from the button at the " +
			"top. Anything you have sent us shows up below it.",
	})
	assert.equal(rows.length, 1)
	assert.equal(rows[0].key, "helpTopicHomeBody")
	assert.equal(short.length, 2)
})

test("SUP-1 — SF-15: the readability report — counts syllables the way the grade level needs", () => {
	assert.equal(syllables("the"), 1)
	assert.equal(syllables("notary"), 3)
	// "simple" is two syllables — the silent-e rule must not eat the "-le".
	assert.equal(syllables("simple"), 2)
	assert.equal(syllables("makes"), 1)
})

test("SUP-1 — SF-15: the readability report — treats a text with no terminal punctuation as one sentence, not zero", () => {
	// Dividing by zero sentences would report Infinity and fail every such entry.
	assert.equal(sentences("a line with no full stop"), 1)
	assert.ok(Number.isFinite(gradeLevel("a line with no full stop")))
})

test("SUP-1 — SF-15: the readability report — only measures help keys", () => {
	const { rows, short } = report({
		helpTopicHomeBody: "One two three four five six seven eight nine ten eleven twelve.",
		docListTitle: "Your documents",
		helpers: "not a help key",
	})
	assert.deepEqual(
		[...rows, ...short].map(r => r.key),
		["helpTopicHomeBody"]
	)
})

	const registry = [
		{ name: "home", helpTopic: "home" },
		{ name: "liveness", helpTopic: "identity_verification" },
	]

test("SUP-1 — every registry help topic is mapped — flags a topic with no entry and no exemption", () => {
	const drift = findHelpDrift(
		registry,
		"static const Map<String, String> exemptions = <String, String>{};\n" +
			"    'home': HelpEntry(\n"
	)
	assert.deepEqual(drift.uncovered, ["identity_verification"])
	assert.deepEqual(drift.orphaned, [])
})

test("SUP-1 — every registry help topic is mapped — accepts a filed exemption, because the DoD allows one", () => {
	const drift = findHelpDrift(
		registry,
		"static const Map<String, String> exemptions = <String, String>{\n" +
			"    'identity_verification': 'the SDK owns this screen',\n  };\n" +
			"    'home': HelpEntry(\n"
	)
	assert.deepEqual(drift.uncovered, [])
	assert.deepEqual(drift.exempt, ["identity_verification"])
})

test("SUP-1 — every registry help topic is mapped — flags dead help — an entry no route points at", () => {
	const drift = findHelpDrift(
		registry,
		"static const Map<String, String> exemptions = <String, String>{};\n" +
			"    'home': HelpEntry(\n    'identity_verification': HelpEntry(\n" +
			"    'a_removed_screen': HelpEntry(\n"
	)
	assert.deepEqual(drift.uncovered, [])
	assert.deepEqual(drift.orphaned, ["a_removed_screen"])
})

test("OPS-1 — a comment inside the builder does not hide the mounted wrapper", async () => {
	const { isWrapperMounted } = await import("./support-coverage.mjs")

	// The window exists so a `SupportScope` mentioned far away cannot satisfy the check.
	// Measured against raw source, a paragraph of explanation inside the builder pushes the
	// real mount past it and the audit reports the wrapper missing when it is right there.
	const withComment = `
        builder: (BuildContext context, Widget? child) => TextScaleScope(
          child: AnalyticsScope(
            service: analytics,
            child: AppShell(
              // OPS-1 — the maintenance and forced-update screens, inside SupportScope so
              // the help affordance still paints over them. NFR-REL-02 requires help to
              // remain reachable below the minimum version, and a gate mounted above the
              // support wrapper would take it away at exactly the moment it is needed.
              child: SupportScope(
                child: OperationalGate(child: child ?? const SizedBox.shrink()),
              ),
            ),
          ),
        ),`
	assert.equal(isWrapperMounted(withComment), true)

	// And it still fails when the wrapper is genuinely absent.
	assert.equal(
		isWrapperMounted(`
        builder: (BuildContext context, Widget? child) => TextScaleScope(
          child: AppShell(child: child ?? const SizedBox.shrink()),
        ),`),
		false
	)
})

test("NPH-OB-8 — a wrapper added around the router does not push the mount out of the window", async () => {
	const { isWrapperMounted } = await import("./support-coverage.mjs")

	// The builder as it stands since NPH-OB-8 added the launch orbit: five widgets deep
	// before `SupportScope(`, which a 400-character window cut in half.
	const withOrbit = `
      builder: (BuildContext context, Widget? child) => Material(
        color: Theme.of(context).colorScheme.surface,
        child: TextScaleScope(
          child: AnalyticsScope(
            service: analytics,
            child: LaunchOrbitGate(
              child: AppShell(
                child: SupportScope(
                  child: OperationalGate(
                    child: DailyLivenessGate(
                      child: child ?? const SizedBox.shrink(),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),`
	assert.equal(isWrapperMounted(withOrbit), true)
})

test("QA-1 — the conformance pack pairs an approved screen with its evidence", async () => {
	const { renderPack, audit } = await import("./conformance-pack.mjs")

	// A tiny wave, against fixtures that do not exist on disk: the point is that a missing
	// pairing is *reported*, not that the real pack happens to be complete today.
	const waves = [
		{
			name: "Fixture",
			rows: [{ screen: "nope.png", ticket: "ghost", evidence: "absent", title: "Ghost" }],
		},
	]
	const result = audit(waves, {
		screensDir: "/nonexistent/screens",
		evidenceDir: "/nonexistent/evidence",
	})
	assert.deepEqual(result.missingApproved, ["nope.png"])
	assert.equal(result.missingEvidence.length, 1)
	assert.deepEqual(result.missingEvidence[0].absent, ["100", "150", "200"])

	// And the rendered pack marks it, rather than omitting the row and looking complete.
	const pack = renderPack(waves, {
		screensDir: "/nonexistent/screens",
		evidenceDir: "/nonexistent/evidence",
	})
	assert.ok(pack.includes("**MISSING**"))
	assert.ok(pack.includes("Ghost"))
})

test("QA-1 — every approved annex screen has a row in the mapping", async () => {
	const { ANNEX_A, ANNEX_A2 } = await import("./conformance-pack.mjs")

	// The mapping is declared rather than inferred, so the risk it carries is a screen
	// silently left out. Annex A binds ten onboarding screens plus help and the security
	// notice; Annex A-2 binds eleven in-app screens.
	assert.equal(ANNEX_A.length, 12)
	assert.equal(ANNEX_A2.length, 11)

	// No screen paired twice, and no evidence name reused across tickets by accident.
	const screens = [...ANNEX_A, ...ANNEX_A2].map(r => r.screen)
	assert.equal(new Set(screens).size, screens.length)
	const pairs = [...ANNEX_A, ...ANNEX_A2].map(r => `${r.ticket}/${r.evidence}`)
	assert.equal(new Set(pairs).size, pairs.length)
})

test("QA-2 — the accessibility report covers all thirteen criteria and hides nothing", async () => {
	const { CRITERIA, counts, renderReport } = await import("./accessibility-report.mjs")

	// AC-A-01..13. A criterion silently dropped is the failure mode a declared mapping
	// carries, so the count is asserted rather than trusted.
	assert.equal(CRITERIA.length, 13)
	const ids = CRITERIA.map(c => c.id)
	assert.deepEqual(
		ids,
		Array.from({ length: 13 }, (_, i) => `AC-A-${String(i + 1).padStart(2, "0")}`)
	)

	// Three need a person, a device or the Client. Showing them green would be a claim that
	// a VoiceOver walkthrough happened when none did.
	const { automated, partial, owed, total } = counts()
	assert.equal(automated + partial + owed, total)
	assert.deepEqual(
		CRITERIA.filter(c => c.state === "owed").map(c => c.id),
		["AC-A-05", "AC-A-06", "AC-A-11"]
	)

	// Anything not fully automated must say what is still missing — a "partial" with no
	// stated gap reads as a pass.
	for (const c of CRITERIA) {
		if (c.state !== "automated") {
			assert.ok(c.gap, `${c.id} is ${c.state} and must state what is owed`)
		}
		assert.ok(c.evidence && c.evidence.length > 40, `${c.id} needs real evidence text`)
	}

	const report = renderReport()
	assert.ok(report.includes("**Owed**"))
	assert.ok(report.includes("AC-A-05"))
})

test("QA-5 — the test plan refuses a citation that names no test", async () => {
	const { findBrokenCitations, counts, CRITERIA } = await import(
		"./functional-test-plan.mjs"
	)

	// The check that makes a plan more than a list of claims: a cited test that was renamed,
	// or never written, is a plan that passes review and proves nothing.
	const broken = findBrokenCitations(
		[{ id: "AC-F-99", cites: ["a test nobody ever wrote"], state: "automated" }],
		"some other test source"
	)
	assert.deepEqual(broken, [{ id: "AC-F-99", cite: "a test nobody ever wrote" }])

	// …and accepts one that does.
	assert.deepEqual(
		findBrokenCitations(
			[{ id: "AC-F-99", cites: ["a real test name"], state: "automated" }],
			"test('a real test name', () {})"
		),
		[]
	)

	// AC-F-01..08, with every real citation resolving against the real corpus.
	assert.equal(CRITERIA.length, 8)
	assert.deepEqual(findBrokenCitations(), [])

	const { automated, partial, owed, total } = counts()
	assert.equal(automated + partial + owed, total)
	// Two need a transport or a handset and must never show as covered.
	assert.deepEqual(
		CRITERIA.filter(c => c.state === "owed").map(c => c.id),
		["AC-F-05", "AC-F-07"]
	)
	for (const c of CRITERIA) {
		if (c.state !== "automated") assert.ok(c.gap, `${c.id} must state what is owed`)
	}
})

test("REL-2 — the privacy declaration fails when it drifts from the code", async () => {
	const { CATEGORIES, findStaleDrawers, renderDeclaration } = await import(
		"./privacy-declaration.mjs"
	)

	// A published declaration that does not match the app is a false statement to a
	// regulator, not a stale document — so a renamed drawer must fail the build.
	const stale = findStaleDrawers(
		[{ id: "x", label: "Ghost data", drawer: "ghost_", linked: true }],
		"static const String prefix = 'documents_';"
	)
	assert.equal(stale.length, 1)
	assert.equal(stale[0].drawer, "ghost_")

	// …and pass when the drawer is really declared, wherever in the library it lives. The
	// first draft searched only the vault doors and fired on correct code, because a door is
	// the route that constructs a store while the prefix belongs to the store class.
	assert.deepEqual(
		findStaleDrawers(
			[{ id: "x", label: "Real", drawer: "notifications_", linked: true }],
			"static const String prefix = 'notifications_';"
		),
		[]
	)

	// The real declaration matches the real code.
	assert.deepEqual(findStaleDrawers(), [])

	// Identity documents are the one category that must never be declared as stored.
	const id = CATEGORIES.find(c => c.id === "government_id")
	assert.ok(id.deletion.includes("Never stored on the device"))
	assert.equal(id.drawer, null)

	// Analytics must be declared unlinked — OBS-1's whole design is that no event carries a
	// name, an email or a document title.
	assert.equal(CATEGORIES.find(c => c.id === "analytics").linked, false)

	const doc = renderDeclaration()
	assert.ok(doc.includes("No location, no contacts, no advertising identifier"))
})

test("OBS-2 — the funnel spec cannot name an event the app does not emit", async () => {
	const { FUNNEL, CONVERSION, ALERTS, findUnpublishedEvents, publishedEvents } =
		await import("./funnel-spec.mjs")

	// A specification describing a dashboard nobody can build is worse than none: it gets
	// configured, shows zero, and the zero is read as a product failure.
	assert.deepEqual(
		findUnpublishedEvents([{ stage: "Ghost", event: "never_emitted" }], new Set(["step_viewed"])),
		["Ghost"]
	)

	// Every real stage resolves against OBS-1's real dictionary.
	const events = publishedEvents()
	assert.deepEqual(findUnpublishedEvents(FUNNEL, events), [])
	assert.deepEqual(findUnpublishedEvents(CONVERSION, events), [])

	// The funnel starts at first launch and ends at completion — OBJ-03's denominator and
	// numerator. A funnel that starts after consent cannot measure the drop-off it exists for.
	assert.equal(FUNNEL[0].step, "welcome")
	assert.equal(FUNNEL.at(-1).step, "success")

	// Every alert is a rate over a window, never a raw count: a count alarm fires on a busy
	// Tuesday and stays silent through a quiet outage.
	for (const alert of ALERTS) {
		assert.match(
			alert.condition,
			/%|rate|median|exceeds/,
			`${alert.name} must be expressed as a rate`
		)
		assert.ok(alert.why.length > 20, `${alert.name} must say why it is worth paging for`)
	}
})

test("HRD-2 — a closed MASVS finding cannot be reopened silently", async () => {
	const { parseFindings, findReopened, CLOSURE_CONTROLS, stripXmlComments } = await import(
		"./masvs-remediation.mjs"
	)

	const findings = parseFindings()
	assert.equal(findings.length, 10)
	assert.equal(findings.filter(f => f.state === "closed").length, 4)

	// Every closed finding has a control that would detect its return. A closed finding with
	// no control is a finding nobody would notice reopening.
	const closed = findings.filter(f => f.state === "closed").map(f => f.id)
	for (const id of closed) {
		assert.ok(
			CLOSURE_CONTROLS.some(c => c.id === id),
			`${id} is closed but has no re-check control`
		)
	}

	// Nothing has reopened.
	assert.deepEqual(findReopened(), [])

	// The controls strip comments first: `api_client.dart` and the Android manifest both
	// *explain* their fix in a comment, and a check that matches its own fix note fires on
	// correct code. Second occurrence of this mistake in the repo (WN-064).
	assert.equal(stripXmlComments('<!-- usesCleartextTraffic="true" was here -->\n<app/>'), "\n<app/>")
})

test("CLO-1 — the handover index counts the repository, not a memory of it", async () => {
	const { inventory, renderPack, GATES } = await import("./handover-pack.mjs")

	const inv = inventory()
	// A handover written at the end is written from memory. These come from the source, so
	// the index is already accurate whenever the engagement ends.
	assert.ok(inv.rtmRows > 200, `expected a populated RTM, got ${inv.rtmRows} rows`)
	assert.ok(inv.writtenNotes > 50, `expected the DES-04 notes, got ${inv.writtenNotes}`)
	assert.ok(inv.risks >= 20, `expected the risk register, got ${inv.risks}`)
	assert.ok(inv.evidenceTickets > 20, `expected generated evidence, got ${inv.evidenceTickets}`)

	// Every gate in the chain is described. An undescribed gate is one the next engineer
	// disables because they cannot tell what it holds.
	const chain = JSON.parse(
		readFileSync(new URL("../../apps/mobile/package.json", import.meta.url), "utf8")
	).scripts.verify
	for (const name of Object.keys(GATES)) {
		assert.ok(chain.includes(name), `${name} is described but not in the verify chain`)
	}
	for (const step of chain.split("&&").map(s => s.trim().replace(/^pnpm /, ""))) {
		assert.ok(GATES[step], `${step} runs in verify but the handover index does not describe it`)
	}

	const pack = renderPack(inv)
	assert.ok(pack.includes("Every unimplemented integration refuses"))
	assert.ok(pack.includes("never to widen its threshold"))
})
