#!/usr/bin/env node
/**
 * release-gate.mjs — TS-07 (reproducible signed builds) and TS-08 (no secrets in the binary or
 * in source control; configuration injected at build time per environment).
 *
 * Usage:
 *   node scripts/mobile/release-gate.mjs [--environment <dev|staging|production>]
 *                                        [--artifact <path-to-.apk|.aab|.ipa>]
 *
 * `--environment` (SHIP-3) names the config the build was made from. For `production` the config
 * itself must be releasable (see checkProductionConfig), and with `--artifact` the compiled Dart
 * code must carry that config's API host — proof the config was injected at all, since a build
 * without `--dart-define-from-file` silently compiles in the `10.0.2.2` development default.
 * On a tag push (GITHUB_REF), the environment must match the tag family: `mobile-v*` builds
 * production, `mobile-stg-v*` builds staging (internal TestFlight / Play internal only).
 *
 * TS-08 is the requirement most easily satisfied on paper and violated in practice, because the
 * usual failure is not a checked-in key — it is a config file that gets *bundled* into the app.
 * A Flutter `assets:` entry copies the file verbatim into the archive, where `unzip` recovers it.
 * So this gate checks the bundling mechanism, not just the current contents.
 */
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join, relative } from "node:path"
import { pathToFileURL } from "node:url"

import { MOBILE_DIR, REPO_ROOT } from "./lib/gates.mjs"

const REQUIRED_ENVIRONMENTS = ["dev", "staging", "production"]

/**
 * Credential-bearing material. Never in the repository, never in a bundled asset, never in the
 * shipped archive — there is no benign version of a checked-in keystore.
 */
const CREDENTIAL_PATTERNS = [
	/\.(jks|keystore|p12|pfx|pem|mobileprovision|cer|p8)$/i,
	/(^|\/)key\.properties$/i,
	/(^|\/)(service-account|google-services|GoogleService-Info)\.(json|plist)$/i,
	/(^|\/)secrets?\./i,
]

/**
 * dotenv-style files. A `.env.example` carries no secret, so this is not a leak — but the whole
 * mechanism is prohibited here: a `.env` in the tree invites a matching `assets:` entry, and that
 * bundles it into the binary. Keeping the example around is keeping the trapdoor. Configuration is
 * injected at build time instead (config/*.json + --dart-define-from-file).
 */
const DOTENV_PATTERNS = [/(^|\/)\.env(\.|$)/i]

const SECRET_BEARING_PATTERNS = [...CREDENTIAL_PATTERNS, ...DOTENV_PATTERNS]

/** Config keys whose presence in a committed, bundled file is a TS-08 violation by name. */
const SECRET_KEY_PATTERN = /(secret|token|password|passwd|credential|private[_-]?key|api[_-]?key|access[_-]?key|client[_-]?secret)/i

/** Values that are obviously not real credentials. */
const PLACEHOLDER_VALUE = /^(|null|changeme|placeholder|todo|tbc|\[TO BE CONFIRMED\]|x{3,}|<[^>]*>)$/i

export class GateReport {
	constructor() {
		this.failures = []
		this.notes = []
		this.checks = 0
	}

	assert(condition, message, detail) {
		this.checks++
		if (!condition) this.failures.push({ message, detail })
	}

	note(message) {
		this.notes.push(message)
	}
}

/** Flutter bundles anything listed under `flutter: assets:` verbatim into the shipped archive. */
export function parseBundledAssets(pubspec) {
	const flutterSection = pubspec.split(/^flutter:\s*$/m)[1]
	if (!flutterSection) return []
	const assetsBlock = flutterSection.split(/^\s{2}assets:\s*$/m)[1]
	if (!assetsBlock) return []

	const assets = []
	for (const line of assetsBlock.split("\n")) {
		const entry = /^\s+-\s+(.+?)\s*$/.exec(line)
		if (entry) assets.push(entry[1])
		else if (line.trim() && !line.startsWith("    ") && !line.trim().startsWith("#")) break
	}
	return assets
}

export function checkNoBundledSecrets(report, pubspec) {
	for (const asset of parseBundledAssets(pubspec)) {
		report.assert(
			!SECRET_BEARING_PATTERNS.some(pattern => pattern.test(asset)),
			`TS-08: pubspec bundles "${asset}" as a Flutter asset`,
			"Bundled assets are copied verbatim into the .apk/.ipa and extract with `unzip`. " +
				"Inject configuration at build time (--dart-define-from-file) instead."
		)
	}
}

export function checkConfigFilesCarryNoSecrets(report, configs) {
	for (const [name, contents] of Object.entries(configs)) {
		let parsed
		try {
			parsed = JSON.parse(contents)
		} catch (error) {
			report.assert(false, `TS-08: config/${name} is not valid JSON`, error.message)
			continue
		}
		for (const [key, value] of Object.entries(parsed)) {
			if (key.startsWith("$")) continue
			const suspicious =
				SECRET_KEY_PATTERN.test(key) && !PLACEHOLDER_VALUE.test(String(value ?? "").trim())
			report.assert(
				!suspicious,
				`TS-08: config/${name} defines "${key}", which reads as a credential`,
				"These files are compiled into the binary and are public. Move it to the CI secret store."
			)
		}
	}
}

export function checkNoTrackedSecretMaterial(report, trackedFiles) {
	for (const file of trackedFiles) {
		report.assert(
			!CREDENTIAL_PATTERNS.some(pattern => pattern.test(file)),
			`TS-08: credential material "${file}" is tracked in source control`,
			"Signing material and provider credentials must never enter the repository."
		)
		report.assert(
			!DOTENV_PATTERNS.some(pattern => pattern.test(file)),
			`TS-08: dotenv file "${file}" is tracked in source control`,
			"This project injects configuration at build time (config/*.json + " +
				"--dart-define-from-file). A dotenv file in the tree invites an `assets:` entry, " +
				"which would bundle it into the binary."
		)
	}
}

export function checkEnvironmentsPresent(report, availableEnvironments) {
	for (const environment of REQUIRED_ENVIRONMENTS) {
		report.assert(
			availableEnvironments.includes(environment),
			`TS-08: no build-time config for the "${environment}" environment`,
			"TS-08 requires configuration injected at build time per environment " +
				"(development, staging, production)."
		)
	}
}

/**
 * Two kinds of file in a SIGNED iOS archive match the credential patterns and are not credentials.
 * They are allowed in the archive only; the repo-level checks above still reject the same names.
 *
 *  - `embedded.mobileprovision`: Apple requires the provisioning profile inside every signed app
 *    (and app extension). It names the team and devices; it holds no private key. Allowed only at
 *    exactly `Payload/<name>.app/` or `Payload/<name>.app/PlugIns/<ext>.appex/`, so a profile
 *    anywhere else (an asset, say) still fails.
 *  - `.pem` / `.cer`: SDKs ship public trust anchors (hyperkyc_flutter's `masterList.pem`). Allowed
 *    only when the entry is read from the archive and holds nothing but CERTIFICATE blocks.
 */
const EMBEDDED_PROVISION = /^Payload\/[^/]+\.app\/(PlugIns\/[^/]+\.appex\/)?embedded\.mobileprovision$/
const CERTIFICATE_FILE = /\.(pem|cer)$/i

/** True when [contents] has at least one CERTIFICATE block and no other PEM block of any kind. */
export function holdsOnlyPublicCertificates(contents) {
	const text = Buffer.isBuffer(contents) ? contents.toString("latin1") : String(contents ?? "")
	const labels = [...text.matchAll(/-----BEGIN ([A-Z0-9 ]+)-----/g)].map(match => match[1])
	return (
		labels.length > 0 &&
		labels.every(label => label === "CERTIFICATE") &&
		!/PRIVATE KEY/i.test(text)
	)
}

/**
 * TS-08 again, at the artifact level: prove the shipped archive carries no config file.
 * [readEntry] returns an entry's bytes; without it, no `.pem` / `.cer` can be shown to be public.
 */
export function checkArtifact(report, entries, artifactPath, readEntry = null) {
	const archive = relative(REPO_ROOT, artifactPath)
	// A name that matches a credential pattern for any reason besides its extension stays a failure.
	const otherPatterns = [...CREDENTIAL_PATTERNS.slice(1), ...DOTENV_PATTERNS]
	for (const entry of entries) {
		let allowed = false
		if (!otherPatterns.some(pattern => pattern.test(entry))) {
			if (EMBEDDED_PROVISION.test(entry)) {
				report.note(`Allowed ${entry}: Apple's embedded provisioning profile (no private key)`)
				allowed = true
			} else if (CERTIFICATE_FILE.test(entry) && readEntry && holdsOnlyPublicCertificates(readEntry(entry))) {
				report.note(`Allowed ${entry}: holds only CERTIFICATE blocks, no private key`)
				allowed = true
			}
		}
		report.assert(
			allowed || !SECRET_BEARING_PATTERNS.some(pattern => pattern.test(entry)),
			`TS-08: ${archive} contains "${entry}"`,
			"The shipped archive must not carry credential-bearing files."
		)
	}
	report.note(`Scanned ${entries.length} entries in ${archive}`)
}

/**
 * TS-07 signing readiness. Reported, never enforced: the Apple Developer and Google Play accounts
 * are Client-owned (TOR Sec. 10.1.4) and unavailable at M0, so failing on their absence would make
 * the pipeline permanently red for a reason no Developer commit can fix.
 */
export function reportSigningReadiness(report, env) {
	const required = {
		Android: ["ANDROID_KEYSTORE_BASE64", "ANDROID_KEYSTORE_PASSWORD", "ANDROID_KEY_ALIAS", "ANDROID_KEY_PASSWORD"],
		iOS: ["IOS_CERTIFICATE_BASE64", "IOS_CERTIFICATE_PASSWORD", "IOS_PROVISIONING_PROFILE_BASE64", "IOS_TEAM_ID"],
	}

	for (const [platform, keys] of Object.entries(required)) {
		const missing = keys.filter(key => !env[key])
		if (missing.length === 0) report.note(`${platform} signing secrets: present — release lane armed`)
		else
			report.note(
				`${platform} signing secrets: ${missing.length}/${keys.length} missing ` +
					`(${missing.join(", ")}) — release lane produces unsigned artifacts only`
			)
	}
}

/** Hosts that only ever mean "not production". */
const NON_PRODUCTION_HOST = /^(localhost|127\.\d+\.\d+\.\d+|10\.0\.2\.2|0\.0\.0\.0)$|(^|[.-])(stg|staging|dev|test)([.-]|$)/i

/** The host of `API_BASE_URL`, or null when it is missing or not a URL. */
export function apiHostOf(config) {
	try {
		return new URL(String(config?.API_BASE_URL ?? "")).hostname || null
	} catch {
		return null
	}
}

/**
 * SHIP-3: a production build must be one the stores can take. Each of these was true of the
 * committed `production.json` or reachable through the release lane on 2026-10-19: an empty Google
 * client id (no Google sign-in in the store build), and a tag push that built against staging.
 *
 * [otherConfigs] are the remaining environment files; production must not share their API host.
 */
export function checkProductionConfig(report, config, otherConfigs = {}) {
	report.assert(
		config?.APP_ENV === "production",
		`SHIP-3: config/production.json has APP_ENV "${config?.APP_ENV ?? ""}"`,
		'A production build must say APP_ENV "production".'
	)

	const host = apiHostOf(config)
	report.assert(
		host !== null && String(config.API_BASE_URL).startsWith("https://"),
		`SHIP-3: config/production.json API_BASE_URL "${config?.API_BASE_URL ?? ""}" is not an https URL`,
		"The store build talks to the production server over TLS only."
	)
	if (host !== null) {
		report.assert(
			!NON_PRODUCTION_HOST.test(host),
			`SHIP-3: config/production.json points at "${host}", which is a local or staging host`,
			"Set API_BASE_URL to the production server."
		)
		for (const [name, other] of Object.entries(otherConfigs)) {
			report.assert(
				apiHostOf(other) !== host,
				`SHIP-3: config/production.json shares its API host "${host}" with config/${name}`,
				"Production and another environment pointing at one server is a staging build in disguise."
			)
		}
	}

	for (const key of ["GOOGLE_SERVER_CLIENT_ID", "GOOGLE_IOS_CLIENT_ID"]) {
		report.assert(
			String(config?.[key] ?? "").trim() !== "",
			`SHIP-3: config/production.json has an empty ${key}`,
			"Without it the Google sign-in button is not drawn, and accounts created with Google " +
				"cannot sign in to the store build (SHIP-2)."
		)
	}
}

/** Tag prefixes the release lane builds from, most specific first. */
const STAGING_TAG_PREFIX = "refs/tags/mobile-stg-v"
const PRODUCTION_TAG_PREFIX = "refs/tags/mobile-v"

/**
 * The environment a tag push must build, or null when [ref] is not a release tag (a manual run
 * builds what it was asked for). A `mobile-stg-v*` tag is an internal TestFlight / Play-internal
 * build against staging; every other `mobile-v*` tag is a release candidate and builds production.
 */
export function environmentForRef(ref) {
	const value = String(ref ?? "")
	if (value.startsWith(STAGING_TAG_PREFIX)) return "staging"
	if (value.startsWith(PRODUCTION_TAG_PREFIX)) return "production"
	return null
}

/**
 * SHIP-3: a tag push builds the environment its tag family names. A staging build from a tag is
 * allowed only for `refs/tags/mobile-stg-v*`; a `mobile-v*` tag that built anything but production
 * is the "tag push that built against staging" this gate exists to stop.
 */
export function checkTagEnvironment(report, ref, environment) {
	const expected = environmentForRef(ref)
	if (expected === null) return
	report.assert(
		environment === expected,
		`SHIP-3: ${ref} built against "${environment ?? ""}", but this tag builds ${expected}`,
		expected === "production"
			? "A mobile-v* tag is a release candidate and must build config/production.json. " +
					"Tag mobile-stg-v* for an internal staging build."
			: "A mobile-stg-v* tag builds config/staging.json for internal testing only."
	)
}

/**
 * App Store Guideline 4.8: an iOS build that offers Google sign-in must also offer Sign in with
 * Apple. iOS draws the Google button only when both Google client ids are set, so that is "offers
 * Google" here; the Apple option is "wired" when the entitlement is present and the plugin is a
 * dependency. Without either, App Review rejects the build, and nothing else in CI would notice.
 */
export function checkAppleSignInWired(report, config, entitlements, pubspec) {
	const offersGoogle = ["GOOGLE_SERVER_CLIENT_ID", "GOOGLE_IOS_CLIENT_ID"].every(
		key => String(config?.[key] ?? "").trim() !== ""
	)
	if (!offersGoogle) return

	report.assert(
		/<key>com\.apple\.developer\.applesignin<\/key>/.test(entitlements ?? ""),
		"Guideline 4.8: the production iOS build offers Google sign-in but Runner.entitlements has no com.apple.developer.applesignin",
		"Add Sign in with Apple (entitlement + the sign_in_with_apple plugin), or remove Google sign-in from the iOS build."
	)
	report.assert(
		/^\s+sign_in_with_apple:/m.test(pubspec ?? ""),
		"Guideline 4.8: the production iOS build offers Google sign-in but pubspec.yaml has no sign_in_with_apple dependency",
		"The entitlement alone draws no button."
	)
}

/**
 * SHIP-3: the compiled Dart code carries the injected config's API host. [binaries] are the
 * contents of each `libapp.so` / `App.framework/App` in the archive.
 */
export function checkArtifactCarriesConfig(report, binaries, host, artifactPath, environment) {
	report.assert(
		binaries.length > 0,
		`SHIP-3: ${relative(REPO_ROOT, artifactPath)} has no compiled Dart code to check`,
		"Expected lib/*/libapp.so (Android) or Frameworks/App.framework/App (iOS)."
	)
	for (const { entry, bytes } of binaries) {
		report.assert(
			host !== null && bytes.includes(Buffer.from(host)),
			`SHIP-3: ${entry} does not carry the ${environment} API host "${host}"`,
			`The build was not made with --dart-define-from-file=config/${environment}.json, so it ` +
				"points at the development default instead."
		)
	}
}

/** Archive entries that hold the compiled Dart code. */
const COMPILED_DART = /(^|\/)libapp\.so$|(^|\/)App\.framework\/App$/

function listConfigs() {
	const dir = join(MOBILE_DIR, "config")
	if (!existsSync(dir)) return {}
	return Object.fromEntries(
		readdirSync(dir)
			.filter(name => name.endsWith(".json"))
			.map(name => [name, readFileSync(join(dir, name), "utf8")])
	)
}

function main() {
	const report = new GateReport()
	const configs = listConfigs()

	checkNoBundledSecrets(report, readFileSync(join(MOBILE_DIR, "pubspec.yaml"), "utf8"))
	checkConfigFilesCarryNoSecrets(report, configs)
	checkEnvironmentsPresent(
		report,
		Object.keys(configs).map(name => name.replace(/\.json$/, ""))
	)
	checkNoTrackedSecretMaterial(
		report,
		execFileSync("git", ["ls-files", "apps/mobile"], { cwd: REPO_ROOT, encoding: "utf8" })
			.split("\n")
			.filter(Boolean)
	)

	const environmentFlag = process.argv.indexOf("--environment")
	const environment = environmentFlag === -1 ? null : process.argv[environmentFlag + 1]
	let environmentConfig = null
	if (environment !== null) {
		const name = `${environment}.json`
		report.assert(
			Boolean(environment) && name in configs,
			`SHIP-3: --environment "${environment ?? ""}" has no config/${name}`,
			`Known environments: ${REQUIRED_ENVIRONMENTS.join(", ")}.`
		)
		try {
			environmentConfig = name in configs ? JSON.parse(configs[name]) : null
		} catch {
			environmentConfig = null // already reported by checkConfigFilesCarryNoSecrets
		}
		checkTagEnvironment(report, process.env.GITHUB_REF, environment)
		if (environment === "production") {
			const others = {}
			for (const [other, contents] of Object.entries(configs)) {
				if (other === name) continue
				try {
					others[other] = JSON.parse(contents)
				} catch {
					// reported above
				}
			}
			checkProductionConfig(report, environmentConfig, others)
			checkAppleSignInWired(
				report,
				environmentConfig,
				readFileSync(join(MOBILE_DIR, "ios", "Runner", "Runner.entitlements"), "utf8"),
				readFileSync(join(MOBILE_DIR, "pubspec.yaml"), "utf8")
			)
		}
	}

	const artifactFlag = process.argv.indexOf("--artifact")
	if (artifactFlag !== -1 && process.argv[artifactFlag + 1]) {
		const artifactPath = process.argv[artifactFlag + 1]
		const entries = execFileSync("unzip", ["-Z1", artifactPath], { encoding: "utf8" })
			.split("\n")
			.filter(Boolean)
		checkArtifact(report, entries, artifactPath, entry =>
			execFileSync("unzip", ["-p", artifactPath, entry], { maxBuffer: 16 * 1024 * 1024 })
		)
		if (environment !== null) {
			const binaries = entries
				.filter(entry => COMPILED_DART.test(entry))
				.map(entry => ({
					entry,
					bytes: execFileSync("unzip", ["-p", artifactPath, entry], { maxBuffer: 512 * 1024 * 1024 }),
				}))
			checkArtifactCarriesConfig(report, binaries, apiHostOf(environmentConfig), artifactPath, environment)
		}
	}

	reportSigningReadiness(report, process.env)

	if (report.failures.length > 0) {
		console.error(`\n✗ Release gate failed — ${report.failures.length} of ${report.checks} checks\n`)
		for (const failure of report.failures) {
			console.error(`  ✗ ${failure.message}`)
			if (failure.detail) console.error(`      ${failure.detail}`)
		}
		console.error("")
		process.exit(1)
	}

	console.log(`\n✓ TS-07 / TS-08 release gate passed — ${report.checks} checks\n`)
	for (const note of report.notes) console.log(`  · ${note}`)
	console.log("")
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}

export { REQUIRED_ENVIRONMENTS, SECRET_BEARING_PATTERNS, CREDENTIAL_PATTERNS, DOTENV_PATTERNS }
