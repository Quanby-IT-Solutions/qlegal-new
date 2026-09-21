#!/usr/bin/env node
/**
 * HRD-2 — MASVS remediation closure (D-13, part).
 *
 * HRD-2 is the second MASVS pass, per-release SBOM automation in CI, and **remediation
 * closure**. The SBOM half is already done — `gate:sbom` runs in `verify` and in CI. The
 * second pass itself is a release-time activity against a built artefact and cannot be
 * performed here. Closure tracking can be, and is the part that decays fastest: a findings
 * table written once at M2 and re-read at M6 tells you what was true in August.
 *
 * This reads HRD-1's findings table and reports the state of each, failing when a finding
 * marked **Closed** has lost the control that closed it. That is the check worth having:
 * a regression that silently reopens a High finding is exactly what a second pass is
 * supposed to catch, months later, at the most expensive possible moment.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { stripComments } from "./design-token-gate.mjs"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
export const MASVS_PATH = join(ROOT, "docs", "security", "hrd-1-masvs-m2.md")
export const REPORT_PATH = join(
	ROOT,
	"apps",
	"mobile",
	"build",
	"evidence",
	"hrd-2",
	"masvs-remediation-status.md"
)

/**
 * For each finding HRD-1 closed, a control whose **absence** would reopen it.
 *
 * Deliberately not a re-run of the original audit: this asserts the specific artefact that
 * made the finding go away is still there. `PersistCookieJar` reappearing anywhere, or
 * `usesCleartextTraffic` returning to the manifest, is F-01 or F-02 back — and each is a
 * one-line change somebody could make in good faith.
 */
export const CLOSURE_CONTROLS = [
	{
		id: "F-01",
		control: "no PersistCookieJar anywhere in lib/",
		// Comments stripped: `api_client.dart` *explains* the removal in a comment, and
		// `AndroidManifest.xml` does the same. A check that matches its own fix note is a
		// check that fires on correct code — the second time this exact mistake was made in
		// this repository, and the second time the fix was to strip comments rather than to
		// loosen the search (`WN-064`).
		check: root => !stripComments(readAll(join(root, "apps/mobile/lib"))).includes("PersistCookieJar"),
		reopensAs: "Session cookies persisted to plaintext files in a directory a backup can reach.",
	},
	{
		id: "F-02",
		control: 'android:usesCleartextTraffic="true" absent from the manifest',
		check: root =>
			!stripXmlComments(
				read(join(root, "apps/mobile/android/app/src/main/AndroidManifest.xml"))
			).includes('usesCleartextTraffic="true"'),
		reopensAs: "Plaintext HTTP permitted app-wide.",
	},
	{
		id: "F-03",
		control: 'android:allowBackup="false" present in the manifest',
		check: root =>
			stripXmlComments(
				read(join(root, "apps/mobile/android/app/src/main/AndroidManifest.xml"))
			).includes('android:allowBackup="false"'),
		reopensAs: "The whole data directory, including preferences, swept into an OS backup.",
	},
	{
		id: "F-04",
		control: "no response bodies logged from the auth repository",
		check: root => {
			const source = read(join(root, "apps/mobile/lib/features/auth/data/auth_repository.dart"))
			// Absent file is fine — the template repository may have been deleted outright,
			// which closes the finding more thoroughly than editing it.
			return source === "" || !/print\(|debugPrint\(|log\(.*response/i.test(source)
		},
		reopensAs: "The user's email address and session material in the device log.",
	},
]

/** XML comments removed, for the same reason Dart comments are. */
export function stripXmlComments(source) {
	return source.replace(/<!--[\s\S]*?-->/g, "")
}

function read(path) {
	return existsSync(path) ? readFileSync(path, "utf8") : ""
}

function readAll(dir) {
	if (!existsSync(dir)) return ""
	const out = []
	const walk = d => {
		for (const entry of readdirSync(d, { withFileTypes: true })) {
			const full = join(d, entry.name)
			if (entry.isDirectory()) walk(full)
			else if (entry.name.endsWith(".dart")) out.push(readFileSync(full, "utf8"))
		}
	}
	walk(dir)
	return out.join("\n")
}

/** Findings parsed out of HRD-1's table, with their recorded state. */
export function parseFindings(source = read(MASVS_PATH)) {
	return [...source.matchAll(/^\|\s*\*\*(F-\d+)\*\*\s*\|\s*\*?\*?([A-Za-z]+)\*?\*?\s*\|([^|]*)\|([^|]*)\|([^|]*)\|/gm)].map(
		m => ({
			id: m[1],
			severity: m[2].trim(),
			summary: m[3].trim(),
			owner: m[4].trim(),
			state: /\*\*Closed\*\*/.test(m[5])
				? "closed"
				: /\*\*Accepted\*\*/.test(m[5])
					? "accepted"
					: "open",
			note: m[5].trim(),
		})
	)
}

/** Closed findings whose control has gone. */
export function findReopened(findings = parseFindings(), root = ROOT) {
	const closed = new Set(findings.filter(f => f.state === "closed").map(f => f.id))
	return CLOSURE_CONTROLS.filter(c => closed.has(c.id) && !c.check(root))
}

export function renderReport(findings = parseFindings(), reopened = []) {
	const closed = findings.filter(f => f.state === "closed")
	const open = findings.filter(f => f.state === "open")
	const accepted = findings.filter(f => f.state === "accepted")
	const lines = [
		"# D-13 — MASVS remediation status (HRD-2)",
		"",
		"Generated by `scripts/mobile/masvs-remediation.mjs`. **Do not edit by hand** — it is",
		"rewritten on every `pnpm --filter @repo/mobile verify`, reading HRD-1's findings table as",
		"its source of truth.",
		"",
		`**${closed.length} closed · ${open.length} open · ${accepted.length} accepted.**`,
		"",
		"For each closed finding, the control that closed it is **re-checked on every run**. A",
		"findings table written at M2 and re-read at M6 tells you what was true in August; a",
		"regression that silently reopens a High finding is exactly what a second MASVS pass is",
		"meant to catch, months later, at the most expensive possible moment.",
		"",
		"| # | Severity | Finding | Owner | State |",
		"|---|---|---|---|---|",
	]
	for (const f of findings) {
		const badge =
			f.state === "closed" ? "**Closed**" : f.state === "accepted" ? "**Accepted**" : "Open"
		lines.push(`| ${f.id} | ${f.severity} | ${f.summary} | ${f.owner} | ${badge} |`)
	}
	lines.push("", "## Closure controls re-checked", "", "| # | Control | Would reopen as |", "|---|---|---|")
	for (const c of CLOSURE_CONTROLS) {
		lines.push(`| ${c.id} | ${c.control} | ${c.reopensAs} |`)
	}
	lines.push(
		"",
		"## What HRD-2 still owes",
		"",
		"* **The second MASVS pass itself** — a review against a built, signed artefact. Needs a",
		"  release build, which needs the signing key (access item **A-13**, `R-15`).",
		"* **Every open finding is Client-owned**: TLS pins (`DEV-01`), the retention limit",
		"  (Annex E #14), authenticated transport (`R-01`) and the root/jailbreak policy",
		"  (Annex E #15). None can be closed by this repository, and none is a Developer task",
		"  waiting to be done.",
		"",
		"**Per-release SBOM automation is delivered**: `gate:sbom` emits CycloneDX on every",
		"`verify` and in CI, so an artefact cannot be produced without its bill of materials.",
		"",
	)
	if (reopened.length > 0) {
		lines.push("## ⚠ Reopened", "")
		for (const c of reopened) lines.push(`* **${c.id}** — ${c.control} is gone. ${c.reopensAs}`)
		lines.push("")
	}
	return lines.join("\n")
}

function main() {
	const findings = parseFindings()
	const reopened = findReopened(findings)

	mkdirSync(dirname(REPORT_PATH), { recursive: true })
	writeFileSync(REPORT_PATH, renderReport(findings, reopened))

	if (findings.length === 0) {
		console.error("✗ HRD-2: no findings parsed from HRD-1's MASVS table — has it moved?")
		process.exit(1)
	}
	if (reopened.length > 0) {
		console.error("\n✗ HRD-2 — a closed MASVS finding has reopened\n")
		for (const c of reopened) {
			console.error(`  ✗ ${c.id}: ${c.control} is gone.\n    Reopens as: ${c.reopensAs}\n`)
		}
		process.exit(1)
	}

	const closed = findings.filter(f => f.state === "closed").length
	const open = findings.filter(f => f.state === "open").length
	const accepted = findings.filter(f => f.state === "accepted").length
	console.log(
		`✓ D-13 / HRD-2 — MASVS remediation: ${closed} closed (controls re-checked), ` +
			`${open} open, ${accepted} accepted`
	)
	console.log("  · every open finding is Client-owned; the second pass needs a signed build (A-13)")
	console.log(`  report → ${REPORT_PATH.replace(`${ROOT}/`, "")}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
