#!/usr/bin/env node
/**
 * analytics-gate.mjs — OBS-1: the dictionary is real, and nothing can transmit yet.
 *
 * Usage:
 *   node scripts/mobile/analytics-gate.mjs
 *
 * Five assertions, each guarding a promise made in the OBS-1 acceptance criteria that a
 * Dart test cannot make on its own.
 *
 *   1. **The event dictionary and the code agree, both ways.** NFR-REL-06 requires events
 *      to be emitted "per an event dictionary agreed with the Client". An agreement the
 *      app has quietly diverged from is worse than none: the Client reads a document, the
 *      dashboard reads the app, and nobody notices until the funnel is wrong. The enum in
 *      `analytics_event.dart` and the table in `docs/design/obs-1-event-dictionary.md`
 *      must contain exactly the same wire names.
 *
 *   2. **Nothing under `lib/core/analytics/` performs network I/O.** Open item #5 leaves
 *      the vendor unselected and #14 leaves data residency unanswered — so there is no
 *      answer to *where* a payload may land, and the only honest build is one that cannot
 *      send it anywhere. This is what makes "ships behind an abstraction" (AC-5) a fact
 *      about the binary rather than an intention.
 *
 *   3. **The release tag's defaults match `pubspec.yaml`.** NFR-REL-01 requires
 *      release-tagged builds. A crash report filed against the wrong version is worse
 *      than no crash report, because it is believed.
 *
 *   4. **Release builds carry `--split-debug-info`.** The other half of NFR-REL-01:
 *      symbolicated stack traces need the symbol files, and they only exist if the build
 *      emits them. Losing the flag is silent — the build succeeds and the traces are
 *      unreadable months later, when the crash matters.
 *
 *   5. **The error handlers are claimed in exactly one place.** A second assignment to
 *      `FlutterError.onError` anywhere in `lib/` silently unhooks crash reporting.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import { collectDartFiles } from "./design-token-gate.mjs"
import { MOBILE_DIR, REPO_ROOT } from "./lib/gates.mjs"

export const EVENT_SOURCE_PATH = join(
	MOBILE_DIR,
	"lib",
	"core",
	"analytics",
	"analytics_event.dart"
)
export const DICTIONARY_PATH = join(
	REPO_ROOT,
	"docs",
	"design",
	"obs-1-event-dictionary.md"
)
export const CONFIG_PATH = join(MOBILE_DIR, "lib", "core", "config", "app_config.dart")
export const PUBSPEC_PATH = join(MOBILE_DIR, "pubspec.yaml")
export const PACKAGE_JSON_PATH = join(MOBILE_DIR, "package.json")

/** The one file allowed to claim the framework error handlers. */
export const CRASH_REPORTER_PATH = "lib/core/analytics/crash_reporter.dart"

/** Packages that would give the analytics layer a way off the device. */
export const NETWORK_IMPORTS = [
	"package:dio/",
	"package:http/",
	"dart:io",
	"dart:html",
	"package:web_socket_channel/",
]

/** Wire names declared in the Dart enum. */
export function readDeclaredEvents(source) {
	return [...source.matchAll(/^\s*\w+\('([a-z0-9_]+)',/gm)].map(match => match[1])
}

/** Delimits the dictionary's event tables from its parameter and consent tables. */
export const EVENT_REGION = /<!-- events:begin -->([\s\S]*?)<!-- events:end -->/g

/**
 * Wire names listed in the dictionary's **event** tables.
 *
 * Scoped by explicit markers rather than by "every backticked cell in column 1": the
 * document also tabulates parameters, value cases and consent states the same way, and a
 * gate that cannot tell an event from a parameter reports twenty failures for none.
 */
export function readDocumentedEvents(markdown) {
	const names = []
	for (const region of markdown.matchAll(EVENT_REGION)) {
		for (const row of region[1].matchAll(/^\|\s*`([a-z0-9_]+)`\s*\|/gm)) {
			names.push(row[1])
		}
	}
	return names
}

/** Analytics sources that import a way to reach the network. */
export function findNetworkCapableFiles(files) {
	return files
		.filter(entry => entry.path.startsWith("lib/core/analytics/"))
		.filter(entry => NETWORK_IMPORTS.some(marker => entry.source.includes(marker)))
		.map(entry => entry.path)
}

/** Files assigning a framework error handler, other than the crash reporter. */
export function findRogueErrorHandlers(files) {
	const assignment = /(FlutterError\.onError|PlatformDispatcher\.instance\.onError)\s*=/
	return files
		.filter(entry => entry.path !== CRASH_REPORTER_PATH)
		.filter(entry => assignment.test(entry.source))
		.map(entry => entry.path)
}

/** `version: 1.0.0+1` → `{ version, build }`. */
export function readPubspecVersion(pubspec) {
	const match = /^version:\s*([0-9][^\s+]*)\+(\d+)\s*$/m.exec(pubspec)
	return match ? { version: match[1], build: match[2] } : null
}

/**
 * SHIP-10: compiled-in version constants. The release tag and the forced-update check read
 * the installed build from the platform (`InstalledBuild`), so any `APP_VERSION` /
 * `BUILD_NUMBER` define left in `AppConfig` is a second source that can drift from
 * `pubspec.yaml` — which is exactly what happened (`1.0.1+4` against `1.0.0+1`).
 */
export function findHardCodedVersion(source) {
	return ["APP_VERSION", "BUILD_NUMBER"].filter(name =>
		new RegExp(`String\\.fromEnvironment\\(\\s*'${name}'`).test(source)
	)
}

/** Release build scripts that do not emit debug symbols. */
export function findUnsymbolicatedReleaseScripts(scripts) {
	return Object.entries(scripts ?? {})
		.filter(([name, command]) => name.endsWith(":release") && command.includes("flutter build"))
		.filter(([, command]) => !command.includes("--split-debug-info"))
		.map(([name]) => name)
}

export function evaluate({ eventSource, dictionary, files, pubspec, configSource, scripts }) {
	const declared = readDeclaredEvents(eventSource)
	const documented = readDocumentedEvents(dictionary)
	const declaredSet = new Set(declared)
	const documentedSet = new Set(documented)

	const pubspecVersion = readPubspecVersion(pubspec)
	const hardCodedVersion = findHardCodedVersion(configSource)

	const result = {
		declared,
		documented,
		undocumented: declared.filter(name => !documentedSet.has(name)),
		unimplemented: documented.filter(name => !declaredSet.has(name)),
		networkCapable: findNetworkCapableFiles(files),
		rogueHandlers: findRogueErrorHandlers(files),
		pubspecVersion,
		hardCodedVersion,
		unsymbolicated: findUnsymbolicatedReleaseScripts(scripts),
	}
	result.clean =
		declared.length > 0 &&
		documented.length > 0 &&
		result.undocumented.length === 0 &&
		result.unimplemented.length === 0 &&
		result.networkCapable.length === 0 &&
		result.rogueHandlers.length === 0 &&
		pubspecVersion !== null &&
		hardCodedVersion.length === 0 &&
		result.unsymbolicated.length === 0
	return result
}

function main() {
	const result = evaluate({
		eventSource: readFileSync(EVENT_SOURCE_PATH, "utf8"),
		dictionary: readFileSync(DICTIONARY_PATH, "utf8"),
		files: collectDartFiles({ excludeDirs: [] }),
		pubspec: readFileSync(PUBSPEC_PATH, "utf8"),
		configSource: readFileSync(CONFIG_PATH, "utf8"),
		scripts: JSON.parse(readFileSync(PACKAGE_JSON_PATH, "utf8")).scripts,
	})

	if (!result.clean) {
		console.error("\n✗ OBS-1 analytics gate failed\n")
		for (const name of result.undocumented) {
			console.error(
				`  ✗ "${name}" is emitted by the app but absent from the event dictionary.\n` +
					"    The Client agreed to a document; the dashboard reads the app. Add the row.\n"
			)
		}
		for (const name of result.unimplemented) {
			console.error(
				`  ✗ "${name}" is in the event dictionary but no longer declared in Dart.\n` +
					"    Either restore it or remove the row — a documented event nobody emits\n" +
					"    reads as a funnel step that never happens.\n"
			)
		}
		for (const path of result.networkCapable) {
			console.error(
				`  ✗ ${path} can reach the network.\n` +
					"    Open item #5 leaves the analytics vendor unselected and #14 leaves data\n" +
					"    residency unanswered, so there is no lawful destination yet. Wiring one is\n" +
					"    OBS-2's, after both are answered — see WN-020.\n"
			)
		}
		for (const path of result.rogueHandlers) {
			console.error(
				`  ✗ ${path} assigns a framework error handler.\n` +
					"    A second assignment silently unhooks crash reporting (NFR-REL-01). Route it\n" +
					`    through ${CRASH_REPORTER_PATH} instead.\n`
			)
		}
		if (result.pubspecVersion === null) {
			console.error("  ✗ pubspec.yaml has no `version: x.y.z+n` line.\n")
		}
		for (const name of result.hardCodedVersion) {
			console.error(
				`  ✗ AppConfig compiles in ${name}.\n` +
					"    The version is read from the installed app (InstalledBuild, SHIP-10); a second,\n" +
					"    compiled-in copy can drift from pubspec.yaml, and a crash report filed against\n" +
					"    the wrong release is worse than none, because it is believed (NFR-REL-01).\n"
			)
		}
		for (const name of result.unsymbolicated) {
			console.error(
				`  ✗ "${name}" builds a release without --split-debug-info.\n` +
					"    NFR-REL-01 requires symbolicated stack traces. Without the symbol files the\n" +
					"    build succeeds and the traces are unreadable later, when they matter.\n"
			)
		}
		process.exit(1)
	}

	console.log(
		`✓ NFR-REL-01 / NFR-REL-06 / SEC-09 — ${result.declared.length} event(s), dictionary in step, ` +
			"0 network paths out of the analytics layer"
	)
	console.log(
		`  release tag ${result.pubspecVersion.version}+${result.pubspecVersion.build} (read from the installed app), ` +
			"debug symbols emitted on every release build"
	)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
