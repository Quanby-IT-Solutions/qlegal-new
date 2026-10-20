/**
 * Tests for the OBS-1 analytics gate.
 *
 * Run: pnpm mobile:gates:test
 *
 * Each assertion is exercised from both directions — it fires on the input it exists to
 * catch, and it stays quiet on the repo's real state. A gate only tested against the
 * current repo passes forever once someone deletes its body.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"

import {
	CONFIG_PATH,
	CRASH_REPORTER_PATH,
	DICTIONARY_PATH,
	EVENT_SOURCE_PATH,
	PACKAGE_JSON_PATH,
	PUBSPEC_PATH,
	evaluate,
	findNetworkCapableFiles,
	findRogueErrorHandlers,
	findUnsymbolicatedReleaseScripts,
	findHardCodedVersion,
	readDeclaredEvents,
	readDocumentedEvents,
	readPubspecVersion,
} from "./analytics-gate.mjs"
import { collectDartFiles } from "./design-token-gate.mjs"

const realInputs = () => ({
	eventSource: readFileSync(EVENT_SOURCE_PATH, "utf8"),
	dictionary: readFileSync(DICTIONARY_PATH, "utf8"),
	files: collectDartFiles({ excludeDirs: [] }),
	pubspec: readFileSync(PUBSPEC_PATH, "utf8"),
	configSource: readFileSync(CONFIG_PATH, "utf8"),
	scripts: JSON.parse(readFileSync(PACKAGE_JSON_PATH, "utf8")).scripts,
})

describe("OBS-1 — the dictionary and the code agree", () => {
	it("reads wire names out of the enum, not Dart names", () => {
		const names = readDeclaredEvents(`
			enum AnalyticsEvent {
			  stepViewed('step_viewed', AnalyticsCategory.essential),
			  helpInvoked('help_invoked', AnalyticsCategory.essential);
			}
		`)
		assert.deepEqual(names, ["step_viewed", "help_invoked"])
	})

	it("reads only the marked event tables, not every table in the document", () => {
		const markdown = [
			"| Parameter | Type |",
			"| `step` | token |",
			"<!-- events:begin -->",
			"| Event | Emitted by |",
			"| `step_viewed` | QAnalyticsStep |",
			"<!-- events:end -->",
			"| `flow` | token |",
		].join("\n")
		assert.deepEqual(readDocumentedEvents(markdown), ["step_viewed"])
	})

	it("fires when the app emits an event the dictionary does not list", () => {
		const result = evaluate({
			...realInputs(),
			// Laid out the way `dart format` lays out an enum, one member per line, because
			// that is the shape the gate reads.
			eventSource: "enum AnalyticsEvent {\n  sneaky('sneaky_event', AnalyticsCategory.essential);\n}",
		})
		assert.equal(result.clean, false)
		assert.deepEqual(result.undocumented, ["sneaky_event"])
	})

	it("fires when the dictionary lists an event the app cannot emit", () => {
		const result = evaluate({
			...realInputs(),
			dictionary:
				"<!-- events:begin -->\n| `ghost_event` | nobody |\n<!-- events:end -->\n",
		})
		assert.equal(result.clean, false)
		assert.ok(result.unimplemented.includes("ghost_event"))
	})

	it("fires when the markers are removed, so the check cannot be silenced", () => {
		const result = evaluate({ ...realInputs(), dictionary: "# no tables here" })
		assert.equal(result.clean, false)
	})
})

describe("OBS-1 — nothing in the analytics layer can reach the network", () => {
	it("flags an analytics file that imports a network client", () => {
		const flagged = findNetworkCapableFiles([
			{
				path: "lib/core/analytics/vendor_sink.dart",
				source: "import 'package:dio/dio.dart';",
			},
		])
		assert.deepEqual(flagged, ["lib/core/analytics/vendor_sink.dart"])
	})

	it("ignores network clients outside the analytics layer", () => {
		const flagged = findNetworkCapableFiles([
			{ path: "lib/services/api/api_client.dart", source: "import 'package:dio/dio.dart';" },
		])
		assert.deepEqual(flagged, [])
	})

	it("the repo as it stands has no path off the device", () => {
		assert.deepEqual(findNetworkCapableFiles(collectDartFiles({ excludeDirs: [] })), [])
	})
})

describe("OBS-1 — the error handlers are claimed once", () => {
	it("flags a second assignment anywhere else in lib/", () => {
		const flagged = findRogueErrorHandlers([
			{ path: "lib/main.dart", source: "FlutterError.onError = (d) {};" },
			{ path: CRASH_REPORTER_PATH, source: "FlutterError.onError = (d) {};" },
		])
		assert.deepEqual(flagged, ["lib/main.dart"])
	})

	it("the repo as it stands claims them only in the crash reporter", () => {
		assert.deepEqual(findRogueErrorHandlers(collectDartFiles({ excludeDirs: [] })), [])
	})
})

describe("OBS-1 — release tagging (NFR-REL-01)", () => {
	it("parses pubspec's version and build", () => {
		assert.deepEqual(readPubspecVersion("name: mobile\nversion: 2.3.4+56\n"), {
			version: "2.3.4",
			build: "56",
		})
	})

	it("AppConfig carries no compiled-in version (SHIP-10)", () => {
		assert.deepEqual(findHardCodedVersion(readFileSync(CONFIG_PATH, "utf8")), [])
	})

	it("fires when a compiled-in version comes back (SHIP-10)", () => {
		const configSource =
			"static const String appVersion = String.fromEnvironment(\n    'APP_VERSION',\n    defaultValue: '1.0.1',\n  );\n" +
			"static const String buildNumber = String.fromEnvironment('BUILD_NUMBER', defaultValue: '4');"
		assert.deepEqual(findHardCodedVersion(configSource), ["APP_VERSION", "BUILD_NUMBER"])
		const result = evaluate({ ...realInputs(), configSource })
		assert.equal(result.clean, false)
	})

	it("fires when pubspec has no version line", () => {
		const result = evaluate({ ...realInputs(), pubspec: "name: mobile\n" })
		assert.equal(result.clean, false)
	})

	it("fires when a release build stops emitting debug symbols", () => {
		assert.deepEqual(
			findUnsymbolicatedReleaseScripts({
				"build:ios:release": "flutter build ipa --release",
				"build:android:release": "flutter build appbundle --split-debug-info=build/symbols",
				test: "flutter test",
			}),
			["build:ios:release"]
		)
	})

	it("both release builds in the repo emit them", () => {
		const scripts = JSON.parse(readFileSync(PACKAGE_JSON_PATH, "utf8")).scripts
		assert.deepEqual(findUnsymbolicatedReleaseScripts(scripts), [])
	})
})

describe("OBS-1 — the repo passes its own gate", () => {
	it("clean against the real inputs", () => {
		const result = evaluate(realInputs())
		assert.equal(result.clean, true, JSON.stringify(result, null, 2))
		assert.ok(result.declared.length >= 19)
	})
})
