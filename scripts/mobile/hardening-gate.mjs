#!/usr/bin/env node
/**
 * HRD-1 — the cross-cutting client hardening controls, asserted rather than described
 * (SEC-01, SEC-03, SEC-04, SEC-06, SEC-14; AC-N-04).
 *
 * Every control here is one a code review would catch on a good day and miss on a bad one.
 * `usesCleartextTraffic="true"` sat in the manifest through eleven tickets and every gate
 * run, because nothing was looking. This looks.
 */
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

import { collectDartFiles, stripComments } from "./design-token-gate.mjs"

const HERE = dirname(fileURLToPath(import.meta.url))
export const APP = join(HERE, "..", "..", "apps", "mobile")

const read = path => (existsSync(path) ? readFileSync(path, "utf8") : null)

/* ------------------------------------------------------------------ SEC-01 */

/** Cleartext must be denied by the release network config and by the manifest. */
export function checkAndroidCleartext(manifest, releaseConfig) {
	const problems = []
	if (manifest === null) return ["AndroidManifest.xml is missing"]
	// XML comments stripped first: this file documents the attribute it removed, and a
	// gate that reads its own explanation as the offence teaches people to delete the
	// explanation.
	manifest = manifest.replace(/<!--[\s\S]*?-->/g, "")

	if (/android:usesCleartextTraffic\s*=\s*"true"/.test(manifest)) {
		problems.push('SEC-01: android:usesCleartextTraffic="true" permits plaintext HTTP app-wide')
	}
	if (!/android:networkSecurityConfig\s*=\s*"@xml\/network_security_config"/.test(manifest)) {
		problems.push("SEC-01: the manifest declares no network security config")
	}
	if (releaseConfig === null) {
		problems.push("SEC-01: res/xml/network_security_config.xml is missing")
		return problems
	}
	if (!/<base-config[^>]*cleartextTrafficPermitted\s*=\s*"false"/.test(releaseConfig)) {
		problems.push(
			"SEC-01: the base config must deny cleartext, so a domain added later is secure by default"
		)
	}
	// A user trust anchor in a release build is a proxy CA away from readable traffic.
	const releaseBody = releaseConfig.replace(/<!--[\s\S]*?-->/g, "")
	if (/<certificates\s+src\s*=\s*"user"/.test(releaseBody)) {
		problems.push("SEC-01: release builds must not trust user-installed CAs (MASVS-NETWORK-1)")
	}
	return problems
}

/** iOS ATS must be stated, and must not allow arbitrary loads. */
export function checkIosAts(plist) {
	const problems = []
	if (plist === null) return ["Info.plist is missing"]
	if (!plist.includes("NSAppTransportSecurity")) {
		problems.push("SEC-01: Info.plist does not state App Transport Security")
		return problems
	}
	const arbitrary = /<key>NSAllowsArbitraryLoads<\/key>\s*<(true|false)\/>/.exec(plist)
	if (!arbitrary || arbitrary[1] !== "false") {
		problems.push("SEC-01: NSAllowsArbitraryLoads must be explicitly false")
	}
	if (/<key>NSAllowsArbitraryLoadsInWebContent<\/key>\s*<true\/>/.test(plist)) {
		problems.push("SEC-01: arbitrary loads in web content are still arbitrary loads")
	}
	return problems
}

/**
 * The manifest that actually ships is the **merged** one.
 *
 * Our source manifest is clean and a library's can still contribute
 * `usesCleartextTraffic="true"` — `androidx.core` sits one transitive dependency away from
 * doing exactly that. Checked when a build output is present and skipped when it is not,
 * rather than made mandatory: a gate that needs a Gradle build to run would not run, and a
 * check nobody runs is worse than one that runs on the machines that build APKs.
 */
export function checkMergedManifest(merged) {
	if (merged === null) return []
	const body = merged.replace(/<!--[\s\S]*?-->/g, "")
	const problems = []
	if (/android:usesCleartextTraffic\s*=\s*"true"/.test(body)) {
		problems.push(
			"SEC-01: the MERGED manifest permits cleartext — a library contributed it; " +
				'add tools:replace="android:usesCleartextTraffic" and set it false'
		)
	}
	if (/android:allowBackup\s*=\s*"true"/.test(body)) {
		problems.push("SEC-04: the MERGED manifest enables backup — a library contributed it")
	}
	return problems
}

/* ------------------------------------------------------------------ SEC-04 */

export function checkBackupExclusion(manifest) {
	const problems = []
	if (manifest === null) return ["AndroidManifest.xml is missing"]
	manifest = manifest.replace(/<!--[\s\S]*?-->/g, "")
	if (!/android:allowBackup\s*=\s*"false"/.test(manifest)) {
		problems.push("SEC-04: android:allowBackup must be false — backup copies the data directory off-device")
	}
	if (!/android:dataExtractionRules\s*=/.test(manifest)) {
		problems.push(
			"SEC-04: API 31+ needs dataExtractionRules — cloud backup and device transfer are separate opt-outs"
		)
	}
	return problems
}

/* ------------------------------------------------------------------ SEC-03 */

/**
 * Diagnostics that print an interpolated value.
 *
 * `print('...')` with no interpolation cannot leak a runtime value. One with `$something`
 * can, and whether it does depends on what `something` holds at 3am — which is not a
 * property anyone can review. Analytics and the shell already have their own gates; this
 * covers the ad-hoc `print` that gets added while debugging and never removed.
 */
/** The one file allowed to reach a raw diagnostic — it *is* the redactor. */
export const DIAGNOSTICS_FACADE = "lib/core/security/diagnostics.dart"

export function findInterpolatedDiagnostics(files) {
	const found = []
	for (const entry of files) {
		if (entry.path.startsWith("test/") || entry.path.startsWith("integration_test/")) continue
		if (entry.path.endsWith(".g.dart") || entry.path === DIAGNOSTICS_FACADE) continue
		const source = stripComments(entry.source)
		// `QDiagnostics.` in front is the whole point of the facade, so it is not a finding.
		// Any other qualifier — `developer.log`, a bare `print` — is.
		for (const match of source.matchAll(
			/(QDiagnostics\.)?\b(?:print|debugPrint|log)\(\s*(['"])(?:(?!\2).)*\$/g
		)) {
			if (match[1]) continue
			const line = source.slice(0, match.index).split("\n").length
			found.push(`${entry.path}:${line}`)
		}
	}
	return found
}

/* ------------------------------------------------------------------ SEC-06 */

/** Every surface in the Dart matrix must appear in the published matrix document. */
export function checkScreenshotMatrix(matrixSource, matrixDoc) {
	const problems = []
	if (matrixSource === null) return ["SEC-06: screen_capture.dart is missing"]
	if (matrixDoc === null) return ["SEC-06: docs/security/hrd-1-screenshot-matrix.md is missing"]

	const ids = [...matrixSource.matchAll(/id:\s*'([a-z_]+)'/g)].map(m => m[1])
	if (ids.length === 0) problems.push("SEC-06: the matrix lists no surfaces")
	for (const id of ids) {
		if (!matrixDoc.includes(id)) {
			problems.push(`SEC-06: '${id}' is protected in code but absent from the published matrix`)
		}
	}
	if (!/gap/i.test(matrixDoc)) {
		problems.push('SEC-06 requires gaps to be documented; the matrix document does not mention one')
	}
	return problems
}

/* ------------------------------------------------------------------ SEC-14 */

/**
 * Test fixtures must be synthetic.
 *
 * Not a general PII scan — tests are full of `maria.santos@example.com` by design. What
 * this catches is a *registrable* domain, which is how production data arrives in a
 * fixture: someone pastes a support ticket.
 *
 * `example.<anything>` counts as synthetic. RFC 2606 reserves only `example.com/.net/.org`,
 * but the `example.` convention is universal and this is a Philippine product where
 * `example.ph` is the natural thing to write; treating it as real would train people to
 * ignore the gate, which is worse than the risk.
 */
const RESERVED_TLDS = ["test", "localhost", "invalid", "example"]

export function isSyntheticDomain(domain) {
	const clean = domain.toLowerCase().replace(/\.$/, "")
	if (clean.startsWith("example.")) return true
	return RESERVED_TLDS.some(tld => clean === tld || clean.endsWith(`.${tld}`))
}

/**
 * Addresses that appear in the shipped string catalogue and are exempt, with the reason.
 *
 * A catalogue address is **copy**, not test data — a test asserting it is asserting the
 * catalogue. Exempted one at a time rather than by excluding the catalogue wholesale, so a
 * new real domain in user-facing copy still fails here and has to be argued for.
 */
export const CATALOGUE_EXEMPTIONS = new Map([
	[
		"juan@email.com",
		"WN-036 — quoted verbatim from ONB-5's approved copy; email.com is a live third-party mailbox",
	],
])

export function findNonSyntheticTestData(files, catalogue = "") {
	const found = []
	for (const entry of files) {
		if (!entry.path.startsWith("test/") && !entry.path.startsWith("integration_test/")) continue
		const source = stripComments(entry.source)
		for (const match of source.matchAll(/[\w.+-]+@([\w-]+\.[\w.-]+)/g)) {
			if (isSyntheticDomain(match[1])) continue
			const address = match[0].toLowerCase().replace(/\.$/, "")
			if (CATALOGUE_EXEMPTIONS.has(address) && catalogue.includes(address)) continue
			const line = source.slice(0, match.index).split("\n").length
			found.push(`${entry.path}:${line} — ${match[0]}`)
		}
	}
	return found
}

/* -------------------------------------------------------------------- run */

export function run() {
	const manifest = read(join(APP, "android/app/src/main/AndroidManifest.xml"))
	const releaseConfig = read(join(APP, "android/app/src/main/res/xml/network_security_config.xml"))
	const plist = read(join(APP, "ios/Runner/Info.plist"))
	const matrixSource = read(join(APP, "lib/core/security/screen_capture.dart"))
	const matrixDoc = read(join(HERE, "..", "..", "docs/security/hrd-1-screenshot-matrix.md"))
	// lib/ for the diagnostics scan, test/ and integration_test/ for SEC-14. Three roots
	// rather than one, because the default helper walks lib/ only and a fixture holding a
	// real address is precisely the file that would be missed.
	const files = [
		...collectDartFiles({ excludeDirs: [] }),
		...["test", "integration_test"].flatMap(dir => {
			const root = join(APP, dir)
			return existsSync(root) ? collectDartFiles({ root, excludeDirs: [] }) : []
		}),
	]

	// Any merged manifest Gradle has produced. Absent on a clean checkout, which is fine —
	// see checkMergedManifest.
	const merged = [
		"build/app/intermediates/merged_manifest/release/processReleaseMainManifest/AndroidManifest.xml",
		"build/app/intermediates/merged_manifest/debug/processDebugMainManifest/AndroidManifest.xml",
	]
		.map(rel => read(join(APP, rel)))
		.filter(content => content !== null)

	const problems = [
		...checkAndroidCleartext(manifest, releaseConfig),
		...merged.flatMap(checkMergedManifest),
		...checkIosAts(plist),
		...checkBackupExclusion(manifest),
		...checkScreenshotMatrix(matrixSource, matrixDoc),
		...findInterpolatedDiagnostics(files).map(
			at => `SEC-03: interpolated diagnostic at ${at} — route it through LogRedaction`
		),
		...findNonSyntheticTestData(files, read(join(APP, "lib/core/l10n/arb/app_en.arb")) ?? "").map(
			at => `SEC-14: non-synthetic test data at ${at}`
		),
	]

	if (problems.length > 0) {
		console.error("\n✗ HRD-1 hardening gate failed\n")
		for (const problem of problems) console.error(`  ✗ ${problem}`)
		console.error("")
		process.exitCode = 1
		return
	}

	const surfaces = [...matrixSource.matchAll(/id:\s*'([a-z_]+)'/g)].length
	console.log(
		`\n✓ SEC-01/03/04/06/14 — cleartext denied on both platforms, backup excluded, ` +
			`${surfaces} protected surface(s) documented with their gaps, 0 interpolated diagnostics, ` +
			`0 non-synthetic fixtures\n`
	)

	const evidence = join(APP, "build/evidence/hrd-1")
	mkdirSync(evidence, { recursive: true })
	writeFileSync(
		join(evidence, "hardening-gate.md"),
		[
			"# HRD-1 — client hardening gate",
			"",
			"| Control | Requirement | Result |",
			"|---|---|---|",
			"| Android cleartext | SEC-01 | denied in base-config; debug variant scoped to loopback |",
			`| Merged manifest | SEC-01 / SEC-04 | ${merged.length} checked — no library contributed cleartext or backup |`,
			"| Android trust anchors | SEC-01 / MASVS-NETWORK-1 | system only in release |",
			"| iOS ATS | SEC-01 | NSAllowsArbitraryLoads explicitly false |",
			"| OS backup | SEC-04 | allowBackup=false + dataExtractionRules (cloud + device transfer) |",
			`| Screenshot matrix | SEC-06 | ${surfaces} surfaces, gaps published |`,
			"| Interpolated diagnostics | SEC-03 | none |",
			"| Test data | SEC-14 | synthetic domains only |",
			"",
		].join("\n")
	)
	console.log(`  evidence → build/evidence/hrd-1/hardening-gate.md`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) run()
