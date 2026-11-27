#!/usr/bin/env node
/**
 * sbom.mjs — REL-1 in-scope "SBOM + dependency-scan hooks (with HRD-2)".
 *
 * Usage:
 *   node scripts/mobile/sbom.mjs                    write the SBOM and run the reproducibility audit
 *   node scripts/mobile/sbom.mjs --out <path>       write it somewhere else
 *
 * Two jobs, one input (`pubspec.lock`):
 *
 * 1. **SBOM.** A CycloneDX 1.5 document naming every resolved package. HRD-2 owns the MASVS pass and
 *    the vulnerability scan itself; REL-1 owns producing the artifact it scans, on every build, so
 *    that the scan is over what actually shipped rather than over a manually assembled list.
 *
 * 2. **Reproducibility audit (TS-07).** A build is only reproducible if its inputs are pinned. A
 *    hosted package is pinned by an exact version plus a sha256; a `git` dependency is pinned only
 *    if its `resolved-ref` is a commit; a `path` dependency is not pinned at all and makes the
 *    build machine-dependent. Anything unpinned fails the gate, because "reproducible" that is
 *    never checked is just a word in a document.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"

import { MOBILE_DIR } from "./lib/gates.mjs"

export const LOCK_PATH = join(MOBILE_DIR, "pubspec.lock")
export const DEFAULT_SBOM_PATH = join(MOBILE_DIR, "build", "sbom", "mobile.cdx.json")

const unquote = value => value.trim().replace(/^["'](.*)["']$/, "$1")

/**
 * `pubspec.lock` is YAML, but a two-level, machine-generated subset of it: fixed indentation, no
 * anchors, no multi-line scalars. Parsing that subset directly keeps the gate dependency-free —
 * adding a YAML package to read the file that lists the packages is a circularity worth avoiding.
 */
export function parsePubspecLock(raw) {
	const packages = []
	const sdks = {}
	let section = null
	let current = null
	let inDescription = false

	for (const line of raw.split("\n")) {
		if (!line.trim() || line.trimStart().startsWith("#")) continue

		if (!/^\s/.test(line)) {
			section = line.split(":")[0].trim()
			current = null
			inDescription = false
			continue
		}

		const indent = line.length - line.trimStart().length
		const [rawKey, ...rest] = line.trim().split(":")
		const key = rawKey.trim()
		const value = unquote(rest.join(":"))

		if (section === "sdks" && indent === 2) {
			sdks[key] = value
			continue
		}
		if (section !== "packages") continue

		if (indent === 2) {
			current = { name: key, dependency: "", source: "", version: "", description: {} }
			packages.push(current)
			inDescription = false
			continue
		}
		if (!current) continue

		if (indent === 4) {
			inDescription = key === "description" && value === ""
			if (!inDescription && value !== "") current[key] = value
			else if (key === "description" && value !== "") current.description = { name: value }
			continue
		}
		if (indent >= 6 && inDescription) current.description[key] = value
	}

	return { packages, sdks }
}

/** `pkg:pub/<name>@<version>` is the Package URL form CycloneDX consumers expect for pub.dev. */
export function purl(pkg) {
	const base = `pkg:pub/${encodeURIComponent(pkg.name)}@${encodeURIComponent(pkg.version)}`
	const url = pkg.description?.url
	return url && url !== "https://pub.dev" ? `${base}?repository_url=${encodeURIComponent(url)}` : base
}

export function buildSbom({ lock, appName, appVersion, serialNumber }) {
	const { packages, sdks } = parsePubspecLock(lock)

	return {
		bomFormat: "CycloneDX",
		specVersion: "1.5",
		serialNumber,
		version: 1,
		metadata: {
			// No timestamp: the SBOM is an input to a reproducibility claim, so it must be
			// byte-identical for identical inputs. A clock reading would make every build differ.
			tools: [{ vendor: "QLegal", name: "scripts/mobile/sbom.mjs", version: "1.0.0" }],
			component: {
				type: "application",
				"bom-ref": `pkg:pub/${appName}@${appVersion}`,
				name: appName,
				version: appVersion,
			},
			properties: Object.entries(sdks).map(([name, constraint]) => ({
				name: `qlegal:sdk:${name}`,
				value: constraint,
			})),
		},
		components: packages.map(pkg => ({
			type: "library",
			"bom-ref": purl(pkg),
			name: pkg.name,
			version: pkg.version,
			purl: purl(pkg),
			scope: pkg.dependency.startsWith("direct") ? "required" : "optional",
			...(pkg.description?.sha256
				? { hashes: [{ alg: "SHA-256", content: pkg.description.sha256 }] }
				: {}),
			properties: [
				{ name: "qlegal:source", value: pkg.source },
				{ name: "qlegal:dependency", value: pkg.dependency },
			],
		})),
	}
}

/**
 * TS-07 reproducibility, plus the handoff HRD-2 needs: which components came from somewhere other
 * than pub.dev, and are therefore outside the advisory feed a pub-only scan covers.
 */
export function auditLock(lock) {
	const { packages } = parsePubspecLock(lock)
	const unpinned = []
	const outsidePubDev = []

	for (const pkg of packages) {
		if (pkg.source === "hosted") {
			if (!/^\d/.test(pkg.version)) unpinned.push({ pkg, reason: "no exact version" })
			else if (!pkg.description?.sha256) unpinned.push({ pkg, reason: "no sha256 in the lockfile" })
			if (pkg.description?.url && pkg.description.url !== "https://pub.dev") outsidePubDev.push(pkg)
		} else if (pkg.source === "git") {
			if (!/^[0-9a-f]{40}$/i.test(pkg.description?.["resolved-ref"] ?? ""))
				unpinned.push({ pkg, reason: "git dependency without a resolved commit" })
			outsidePubDev.push(pkg)
		} else if (pkg.source === "path") {
			unpinned.push({ pkg, reason: "path dependency — resolves against the build machine" })
		} else if (pkg.source !== "sdk") {
			outsidePubDev.push(pkg)
		}
	}

	return { packages, unpinned, outsidePubDev, reproducible: unpinned.length === 0 }
}

function readAppIdentity() {
	const pubspec = readFileSync(join(MOBILE_DIR, "pubspec.yaml"), "utf8")
	const name = /^name:\s*(\S+)/m.exec(pubspec)?.[1] ?? "mobile"
	const version = /^version:\s*(\S+)/m.exec(pubspec)?.[1] ?? "0.0.0"
	return { appName: name, appVersion: version }
}

function main() {
	const outFlag = process.argv.indexOf("--out")
	const outPath = outFlag !== -1 && process.argv[outFlag + 1] ? process.argv[outFlag + 1] : DEFAULT_SBOM_PATH
	const lock = readFileSync(LOCK_PATH, "utf8")
	const { appName, appVersion } = readAppIdentity()

	const audit = auditLock(lock)
	const sbom = buildSbom({
		lock,
		appName,
		appVersion,
		// Derived from the lockfile, not from a clock or a random source: the same dependency set
		// must always produce the same document (TS-07).
		serialNumber: `urn:uuid:${deterministicUuid(lock)}`,
	})

	mkdirSync(dirname(outPath), { recursive: true })
	writeFileSync(outPath, `${JSON.stringify(sbom, null, "\t")}\n`)

	if (!audit.reproducible) {
		console.error(`\n✗ TS-07: ${audit.unpinned.length} dependency(ies) are not pinned\n`)
		for (const entry of audit.unpinned) console.error(`  ✗ ${entry.pkg.name} — ${entry.reason}`)
		console.error("\n  A build whose inputs can move is not reproducible. Pin, then rerun.\n")
		process.exit(1)
	}

	console.log(`\n✓ SBOM written — ${sbom.components.length} components → ${outPath}`)
	console.log(`  TS-07: every dependency pinned (exact version + sha256, or a resolved git commit)`)
	if (audit.outsidePubDev.length > 0) {
		console.log(
			`\n  ${audit.outsidePubDev.length} component(s) resolve outside pub.dev and are outside a\n` +
				"  pub-only advisory feed — flagged for HRD-2's dependency scan:"
		)
		for (const pkg of audit.outsidePubDev) console.log(`    · ${pkg.name} (${pkg.source})`)
	}
	console.log("")
}

/** FNV-1a over the lockfile, formatted as a UUIDv8-shaped identifier. Stable, not secret. */
export function deterministicUuid(input) {
	let hex = ""
	for (let block = 0; block < 4; block++) {
		let hash = 0x811c9dc5
		for (let i = block; i < input.length; i += 4) {
			hash ^= input.charCodeAt(i)
			hash = Math.imul(hash, 0x01000193) >>> 0
		}
		hex += hash.toString(16).padStart(8, "0")
	}
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
