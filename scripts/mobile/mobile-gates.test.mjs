/**
 * Tests for the REL-1 mobile quality gates.
 *
 * Run: pnpm mobile:gates:test
 *
 * A gate that silently passes is worse than no gate, because it is mistaken for coverage. So each
 * check is tested from both directions — it fires on the bad input, and it stays quiet on the good
 * one — and the repo's real configuration is asserted against the same functions CI runs.
 */
import assert from "node:assert/strict"
import { generateKeyPairSync } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"

import { evaluate as evaluateAnalyzer } from "./analyzer-gate.mjs"
import {
	evaluate as evaluateCoverage,
	evaluateIntegrationTest,
	evaluateOnboardingScreens,
} from "./coverage-gate.mjs"
import {
	createJwtAssertion,
	internalTrackPayload,
	parseServiceAccount,
	publishBundle,
} from "./play-upload.mjs"
import { auditLock, buildSbom, parsePubspecLock } from "./sbom.mjs"
import {
	GateReport,
	REQUIRED_ENVIRONMENTS,
	apiHostOf,
	checkArtifact,
	checkArtifactCarriesConfig,
	checkConfigFilesCarryNoSecrets,
	checkProductionConfig,
	checkTagEnvironment,
	checkEnvironmentsPresent,
	environmentForRef,
	checkNoBundledSecrets,
	checkNoTrackedSecretMaterial,
	parseBundledAssets,
	reportSigningReadiness,
} from "./release-gate.mjs"
import {
	ANALYSIS_BASELINE_PATH,
	COVERAGE_GATE_PATH,
	MOBILE_DIR,
	REPO_ROOT,
	classifyCoverage,
	diffAgainstBaseline,
	matchesAny,
	parseAnalyzerOutput,
	parseLcov,
	percentage,
	readJson,
	tally,
} from "./lib/gates.mjs"

const analyzerLine = (severity, code, file) =>
	`${severity}|STATIC_WARNING|${code}|${join(MOBILE_DIR, file)}|10|4|2|message text`

// ---------------------------------------------------------------- NFR-REL-03

describe("TC-REL-1-01 — analyzer parsing", () => {
	it("parses the dart machine format and drops line numbers from the fingerprint", () => {
		const issues = parseAnalyzerOutput(
			[
				analyzerLine("WARNING", "UNREACHABLE_SWITCH_CASE", "lib/a.dart"),
				analyzerLine("INFO", "DEPRECATED_MEMBER_USE", "lib/b.dart"),
			].join("\n")
		)
		assert.equal(issues.length, 2)
		assert.deepEqual(issues[0], {
			severity: "WARNING",
			type: "STATIC_WARNING",
			code: "UNREACHABLE_SWITCH_CASE",
			file: "lib/a.dart",
			message: "message text",
		})
	})

	it("ignores progress output and malformed lines", () => {
		assert.deepEqual(parseAnalyzerOutput("Analyzing mobile...\n\n43 issues found.\n"), [])
	})

	it("keeps a message that itself contains a pipe", () => {
		const [issue] = parseAnalyzerOutput(
			`INFO|LINT|X|${join(MOBILE_DIR, "lib/a.dart")}|1|1|1|use a || b`
		)
		assert.equal(issue.message, "use a || b")
	})

	it("counts repeated issues per file", () => {
		const counts = tally(
			parseAnalyzerOutput(
				[
					analyzerLine("INFO", "DEPRECATED_MEMBER_USE", "lib/a.dart"),
					analyzerLine("INFO", "DEPRECATED_MEMBER_USE", "lib/a.dart"),
				].join("\n")
			)
		)
		assert.deepEqual(counts, { "INFO|DEPRECATED_MEMBER_USE|lib/a.dart": 2 })
	})
})

describe("TC-REL-1-02 — NFR-REL-03 zero errors, zero new warnings", () => {
	const baseline = { "INFO|DEPRECATED_MEMBER_USE|lib/a.dart": 2 }

	it("passes when the recorded issues are unchanged", () => {
		const result = diffAgainstBaseline({ "INFO|DEPRECATED_MEMBER_USE|lib/a.dart": 2 }, baseline)
		assert.equal(result.clean, true)
	})

	it("fails on a warning in a file that had none", () => {
		const result = diffAgainstBaseline(
			{ ...baseline, "WARNING|UNUSED_LOCAL|lib/b.dart": 1 },
			baseline
		)
		assert.equal(result.clean, false)
		assert.deepEqual(result.introduced, [
			{ key: "WARNING|UNUSED_LOCAL|lib/b.dart", count: 1, allowed: 0 },
		])
	})

	it("fails when a baselined issue gets more numerous", () => {
		const result = diffAgainstBaseline({ "INFO|DEPRECATED_MEMBER_USE|lib/a.dart": 3 }, baseline)
		assert.equal(result.clean, false)
		assert.equal(result.worsened[0].count, 3)
	})

	it("fails on an ERROR even when the baseline would allow it", () => {
		const result = diffAgainstBaseline(
			{ "ERROR|UNDEFINED_METHOD|lib/a.dart": 1 },
			{ "ERROR|UNDEFINED_METHOD|lib/a.dart": 1 }
		)
		assert.equal(result.clean, false, "NFR-REL-03 permits zero errors unconditionally")
	})

	it("reports fixed issues so the baseline can be tightened", () => {
		const result = diffAgainstBaseline({ "INFO|DEPRECATED_MEMBER_USE|lib/a.dart": 1 }, baseline)
		assert.equal(result.clean, true)
		assert.deepEqual(result.resolved, [
			{ key: "INFO|DEPRECATED_MEMBER_USE|lib/a.dart", count: 1, allowed: 2 },
		])
	})

	it("end-to-end: a new warning fails against the committed baseline", () => {
		const committed = readJson(ANALYSIS_BASELINE_PATH)
		const result = evaluateAnalyzer({
			analyzerOutput: analyzerLine("WARNING", "BRAND_NEW_LINT", "lib/core/theme/app_styles.dart"),
			baseline: committed,
		})
		assert.equal(result.clean, false)
	})
})

describe("TC-REL-1-03 — the committed analyzer baseline", () => {
	const baseline = readJson(ANALYSIS_BASELINE_PATH)

	it("records no ERROR entries", () => {
		const errors = Object.keys(baseline.issues).filter(key => key.startsWith("ERROR|"))
		assert.deepEqual(errors, [], "NFR-REL-03 permits zero errors; none may be baselined")
	})

	it("fingerprints by severity, code and file only", () => {
		for (const key of Object.keys(baseline.issues)) {
			assert.match(key, /^(INFO|WARNING)\|[A-Z_]+\|lib\/.+\.dart$/)
		}
	})
})

// ---------------------------------------------------------------- NFR-REL-04

describe("TC-REL-1-04 — lcov parsing and scope", () => {
	const lcov = [
		"SF:lib/features/auth/data/auth_repository.dart",
		"DA:1,1",
		"DA:2,0",
		"end_of_record",
		"SF:lib/features/auth/presentation/screens/login_screen.dart",
		"DA:1,0",
		"DA:2,0",
		"end_of_record",
		"SF:lib/features/auth/data/models/user_model.g.dart",
		"DA:1,1",
		"end_of_record",
	].join("\n")

	const config = {
		exclude: ["lib/**/*.g.dart", "lib/**/*.freezed.dart", "lib/main.dart", "lib/app.dart"],
		uiPatterns: ["lib/**/presentation/screens/**", "lib/shared/widgets/**"],
	}

	it("reads hit and found counts per file", () => {
		const records = parseLcov(lcov)
		assert.equal(records.length, 3)
		assert.deepEqual(records[0], {
			file: "lib/features/auth/data/auth_repository.dart",
			found: 2,
			hit: 1,
		})
	})

	it("separates business logic, UI and generated code", () => {
		const groups = classifyCoverage(parseLcov(lcov), config)
		assert.deepEqual(groups.businessLogic.map(r => r.file), [
			"lib/features/auth/data/auth_repository.dart",
		])
		assert.deepEqual(groups.ui.map(r => r.file), [
			"lib/features/auth/presentation/screens/login_screen.dart",
		])
		assert.deepEqual(groups.excluded.map(r => r.file), [
			"lib/features/auth/data/models/user_model.g.dart",
		])
	})

	it("keeps generated code out of the business-logic number", () => {
		const groups = classifyCoverage(parseLcov(lcov), config)
		// Generated code is fully covered here; including it would lift 50% to 66.7%.
		assert.equal(percentage(groups.businessLogic).pct, 50)
	})

	it("treats an empty population as complete rather than dividing by zero", () => {
		assert.deepEqual(percentage([]), { found: 0, hit: 0, pct: 100 })
	})
})

describe("TC-REL-1-05 — glob matching", () => {
	it("matches ** across directories and * within a segment", () => {
		assert.equal(matchesAny("lib/a/b/c.g.dart", ["lib/**/*.g.dart"]), true)
		assert.equal(matchesAny("lib/c.g.dart", ["lib/**/*.g.dart"]), true)
		assert.equal(matchesAny("lib/c.dart", ["lib/**/*.g.dart"]), false)
	})

	it("does not let * cross a path separator", () => {
		assert.equal(matchesAny("lib/a/b.dart", ["lib/*.dart"]), false)
		assert.equal(matchesAny("lib/b.dart", ["lib/*.dart"]), true)
	})
})

describe("TC-REL-1-06 — onboarding widget-test gate arms itself", () => {
	const config = readJson(COVERAGE_GATE_PATH)

	it("requires nothing while ONB-1..11 do not exist", () => {
		const result = evaluateOnboardingScreens(config, [
			"lib/features/onboarding/presentation/screens/onboarding_screen.dart", // template, ignored
		])
		assert.deepEqual(result.screens, [])
		assert.equal(result.satisfied, true)
	})

	it("fails as soon as a screen lands without a widget test", () => {
		const result = evaluateOnboardingScreens(config, [
			"lib/features/onboarding/presentation/screens/welcome_screen.dart",
		])
		assert.deepEqual(result.untested, [
			"lib/features/onboarding/presentation/screens/welcome_screen.dart",
		])
		assert.equal(result.satisfied, false)
	})

	it("passes once the matching widget test exists", () => {
		const result = evaluateOnboardingScreens(config, [
			"lib/features/onboarding/presentation/screens/welcome_screen.dart",
			"test/features/onboarding/welcome_screen_test.dart",
		])
		assert.deepEqual(result.untested, [])
		assert.equal(result.satisfied, true)
	})
})

describe("TC-REL-1-07 — coverage ratchet", () => {
	const base = {
		exclude: [],
		uiPatterns: [],
		onboardingScreenGate: readJson(COVERAGE_GATE_PATH).onboardingScreenGate,
		integrationTestGate: readJson(COVERAGE_GATE_PATH).integrationTestGate,
	}
	const lcov = "SF:lib/x.dart\nDA:1,1\nDA:2,1\nDA:3,0\nDA:4,0\nend_of_record"

	it("holds when coverage is at the floor", () => {
		const result = evaluateCoverage({ lcov, config: { ...base, target: 70, floor: 50 }, files: [] })
		assert.equal(result.businessLogic.pct, 50)
		assert.equal(result.passed, true)
		assert.equal(result.meetsTarget, false, "50% is below the contractual 70%")
	})

	it("fails when coverage regresses below the floor", () => {
		const result = evaluateCoverage({ lcov, config: { ...base, target: 70, floor: 60 }, files: [] })
		assert.equal(result.passed, false)
	})

	it("enforces the contractual target once the floor reaches it", () => {
		const config = { ...base, target: 70, floor: 70 }
		assert.equal(evaluateCoverage({ lcov, config, files: [] }).hardGate, true)
		assert.equal(evaluateCoverage({ lcov, config, files: [] }).passed, false, "50% < 70%")
	})

	it("fails on an untested onboarding screen even when the percentage is fine", () => {
		const result = evaluateCoverage({
			lcov: "SF:lib/x.dart\nDA:1,1\nend_of_record",
			config: { ...base, target: 70, floor: 0 },
			files: ["lib/features/onboarding/presentation/screens/welcome_screen.dart"],
		})
		assert.equal(result.businessLogic.pct, 100)
		assert.equal(result.onboarding.satisfied, false)
		assert.equal(result.passed, false, "NFR-REL-04 also requires a widget test per screen")
	})
})

describe("TC-REL-1-08 — the committed coverage gate config", () => {
	const config = readJson(COVERAGE_GATE_PATH)

	it("keeps the contractual target at 70%", () => {
		assert.equal(config.target, 70, "NFR-REL-04 fixes 70%; the gate may not lower it")
	})

	it("never records a floor above the target", () => {
		assert.ok(config.floor <= config.target)
	})

	it("excludes generated sources from the business-logic number", () => {
		assert.ok(config.exclude.includes("lib/**/*.g.dart"))
		assert.ok(config.exclude.includes("lib/**/*.freezed.dart"))
	})
})

// ---------------------------------------------------------------- TS-07 / TS-08

describe("TC-REL-1-09 — bundled-asset detection", () => {
	it("reads the assets list out of pubspec", () => {
		const pubspec = "flutter:\n  uses-material-design: true\n\n  assets:\n    - .env\n    - assets/img/\n"
		assert.deepEqual(parseBundledAssets(pubspec), [".env", "assets/img/"])
	})

	it("returns nothing when no assets are declared", () => {
		assert.deepEqual(parseBundledAssets("flutter:\n  uses-material-design: true\n"), [])
	})

	it("fails a pubspec that bundles a dotenv file", () => {
		const report = new GateReport()
		checkNoBundledSecrets(report, "flutter:\n  assets:\n    - .env\n")
		assert.equal(report.failures.length, 1)
		assert.match(report.failures[0].message, /bundles "\.env"/)
	})

	it("fails a pubspec that bundles signing material", () => {
		const report = new GateReport()
		checkNoBundledSecrets(report, "flutter:\n  assets:\n    - keys/upload.jks\n")
		assert.equal(report.failures.length, 1)
	})

	it("passes ordinary image assets", () => {
		const report = new GateReport()
		checkNoBundledSecrets(report, "flutter:\n  assets:\n    - assets/qee/\n")
		assert.deepEqual(report.failures, [])
	})
})

describe("TC-REL-1-10 — config files must carry no credentials", () => {
	it("fails a config that defines something credential-shaped", () => {
		const report = new GateReport()
		checkConfigFilesCarryNoSecrets(report, {
			"production.json": JSON.stringify({ API_KEY: "live_abc123" }),
		})
		assert.equal(report.failures.length, 1)
		assert.match(report.failures[0].message, /API_KEY/)
	})

	it("allows an explicit placeholder, since Annex E values are not guessed", () => {
		const report = new GateReport()
		checkConfigFilesCarryNoSecrets(report, {
			"production.json": JSON.stringify({ ANALYTICS_API_KEY: "[TO BE CONFIRMED]" }),
		})
		assert.deepEqual(report.failures, [])
	})

	it("allows ordinary non-secret configuration", () => {
		const report = new GateReport()
		checkConfigFilesCarryNoSecrets(report, {
			"dev.json": JSON.stringify({ API_BASE_URL: "http://10.0.2.2:3200/api", API_VERSION: "v1" }),
		})
		assert.deepEqual(report.failures, [])
	})

	it("fails invalid JSON rather than skipping the file", () => {
		const report = new GateReport()
		checkConfigFilesCarryNoSecrets(report, { "dev.json": "{ not json" })
		assert.equal(report.failures.length, 1)
	})
})

describe("TC-REL-1-11 — source control and artifact scanning", () => {
	it("fails on tracked credential material", () => {
		const report = new GateReport()
		checkNoTrackedSecretMaterial(report, ["apps/mobile/android/upload.jks"])
		assert.equal(report.failures.length, 1)
		assert.match(report.failures[0].message, /credential material/)
	})

	it("fails on a tracked dotenv file, with the mechanism as the reason", () => {
		const report = new GateReport()
		checkNoTrackedSecretMaterial(report, ["apps/mobile/.env.example"])
		assert.equal(report.failures.length, 1)
		assert.match(report.failures[0].message, /dotenv file/)
		assert.match(report.failures[0].detail, /bundle it into the binary/)
	})

	it("passes ordinary sources", () => {
		const report = new GateReport()
		checkNoTrackedSecretMaterial(report, ["apps/mobile/lib/main.dart", "apps/mobile/config/dev.json"])
		assert.deepEqual(report.failures, [])
	})

	it("fails an archive that ships a config file", () => {
		const report = new GateReport()
		checkArtifact(report, ["classes.dex", "assets/flutter_assets/.env"], "/tmp/app.apk")
		assert.equal(report.failures.length, 1)
		assert.match(report.failures[0].message, /\.env/)
	})

	it("passes a clean archive", () => {
		const report = new GateReport()
		checkArtifact(report, ["classes.dex", "AndroidManifest.xml"], "/tmp/app.apk")
		assert.deepEqual(report.failures, [])
	})

	describe("a signed IPA (TS-08)", () => {
		const CERT = "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n"
		const KEY = "-----BEGIN PRIVATE KEY-----\nMIIE\n-----END PRIVATE KEY-----\n"
		const scan = (entries, readEntry = null) => {
			const report = new GateReport()
			checkArtifact(report, entries, "/tmp/app.ipa", readEntry)
			return report
		}

		it("allows Apple's embedded.mobileprovision in the app and in an extension, and says so", () => {
			const report = scan([
				"Payload/Runner.app/embedded.mobileprovision",
				"Payload/Runner.app/PlugIns/Share.appex/embedded.mobileprovision",
			])
			assert.deepEqual(report.failures, [])
			assert.equal(report.notes.filter(note => /^Allowed .*embedded\.mobileprovision/.test(note)).length, 2)
		})

		it("fails a provisioning profile anywhere else", () => {
			for (const entry of [
				"Payload/Runner.app/Assets/x.mobileprovision",
				"Payload/Runner.app/Frameworks/embedded.mobileprovision",
				"embedded.mobileprovision",
				"Payload/Runner.app/embedded.mobileprovision/../x.mobileprovision",
			]) {
				assert.equal(scan([entry]).failures.length, 1, entry)
			}
		})

		it("allows a .pem that holds only CERTIFICATE blocks, and says so", () => {
			const entry = "Payload/Runner.app/HyperKYCResources.bundle/masterList.pem"
			const report = scan([entry], () => Buffer.from(CERT + CERT))
			assert.deepEqual(report.failures, [])
			assert.ok(report.notes.some(note => note.startsWith(`Allowed ${entry}`)))
		})

		it("fails a .pem or .cer that holds a private key, or that cannot be read", () => {
			const entry = "Payload/Runner.app/HyperKYCResources.bundle/masterList.pem"
			assert.equal(scan([entry], () => Buffer.from(CERT + KEY)).failures.length, 1)
			assert.equal(scan([entry], () => Buffer.from(KEY)).failures.length, 1)
			assert.equal(scan([entry], () => Buffer.from("-----BEGIN RSA PRIVATE KEY-----\n")).failures.length, 1)
			assert.equal(scan([entry], () => Buffer.from("no pem here")).failures.length, 1)
			assert.equal(scan([entry]).failures.length, 1) // no reader: cannot prove it public
			assert.equal(scan(["Payload/Runner.app/ca.cer"], () => Buffer.from(KEY)).failures.length, 1)
		})

		it("still fails .p12, .p8, .jks, .pfx and .keystore, whatever they hold", () => {
			for (const name of ["a.p12", "AuthKey.p8", "release.jks", "a.pfx", "release.keystore"]) {
				const report = scan([`Payload/Runner.app/${name}`], () => Buffer.from(CERT))
				assert.equal(report.failures.length, 1, name)
			}
		})

		it("a certificate file whose name is credential-bearing for another reason still fails", () => {
			const report = scan(["Payload/Runner.app/secrets.pem", "Payload/Runner.app/.env.pem"], () => Buffer.from(CERT))
			assert.equal(report.failures.length, 2)
		})
	})
})

describe("TC-REL-1-12 — per-environment configuration (TS-08)", () => {
	it("requires development, staging and production", () => {
		const report = new GateReport()
		checkEnvironmentsPresent(report, ["dev"])
		assert.equal(report.failures.length, 2)
	})

	it("passes when all three are present", () => {
		const report = new GateReport()
		checkEnvironmentsPresent(report, REQUIRED_ENVIRONMENTS)
		assert.deepEqual(report.failures, [])
	})
})

describe("TC-REL-1-13 — signing readiness is reported, never enforced", () => {
	it("reports missing secrets without failing the build", () => {
		const report = new GateReport()
		reportSigningReadiness(report, {})
		assert.deepEqual(report.failures, [], "Client-owned accounts must not redden the pipeline")
		assert.equal(report.notes.length, 2)
		assert.match(report.notes[0], /missing/)
	})

	it("reports an armed lane when the secrets are present", () => {
		const report = new GateReport()
		reportSigningReadiness(report, {
			ANDROID_KEYSTORE_BASE64: "x",
			ANDROID_KEYSTORE_PASSWORD: "x",
			ANDROID_KEY_ALIAS: "x",
			ANDROID_KEY_PASSWORD: "x",
			IOS_CERTIFICATE_BASE64: "x",
			IOS_CERTIFICATE_PASSWORD: "x",
			IOS_PROVISIONING_PROFILE_BASE64: "x",
			IOS_TEAM_ID: "x",
		})
		assert.ok(report.notes.every(note => /armed/.test(note)))
	})
})

describe("TC-REL-1-14 — the repository's own release posture", () => {
	const report = new GateReport()
	const pubspec = readFileSync(join(MOBILE_DIR, "pubspec.yaml"), "utf8")

	it("bundles no credential-bearing asset", () => {
		checkNoBundledSecrets(report, pubspec)
		assert.deepEqual(report.failures, [])
	})

	it("no longer declares a .env asset at all", () => {
		assert.equal(
			parseBundledAssets(pubspec).includes(".env"),
			false,
			"a bundled .env ships verbatim inside the .apk/.ipa"
		)
	})

	it("ships build-time config for all three environments", () => {
		const environments = new GateReport()
		checkEnvironmentsPresent(environments, REQUIRED_ENVIRONMENTS)
		for (const name of REQUIRED_ENVIRONMENTS) {
			const config = readJson(join(MOBILE_DIR, "config", `${name}.json`))
			assert.ok(config.API_BASE_URL, `config/${name}.json has no API_BASE_URL`)
			assert.equal(config.API_VERSION, "v1", "TS-05 pins the published contract version")
		}
	})

	it("reads configuration through String.fromEnvironment, not a runtime file read", () => {
		const appConfig = readFileSync(join(MOBILE_DIR, "lib/core/config/app_config.dart"), "utf8")
		assert.match(appConfig, /String\.fromEnvironment/)
		assert.doesNotMatch(appConfig, /dotenv/i)
	})
})

// ---------------------------------------------------------------- NFR-REL-04, third population

describe("TC-REL-1-17 — primary-journey integration-test gate arms itself", () => {
	const config = {
		onboardingScreenGate: {
			screenGlob: "lib/features/onboarding/presentation/screens/**/*.dart",
			ignoreScreens: ["lib/features/onboarding/presentation/screens/onboarding_screen.dart"],
		},
		integrationTestGate: {
			testGlob: "integration_test/**/*_test.dart",
			primaryJourneyGlob: "integration_test/primary_journey*_test.dart",
		},
	}

	it("requires nothing while no onboarding screen exists to drive", () => {
		const result = evaluateIntegrationTest(config, ["lib/main.dart", "test/widget_test.dart"])
		assert.equal(result.required, false)
		assert.equal(result.satisfied, true)
	})

	it("becomes binding as soon as the first real onboarding screen lands", () => {
		const result = evaluateIntegrationTest(config, [
			"lib/features/onboarding/presentation/screens/welcome_screen.dart",
		])
		assert.equal(result.required, true)
		assert.equal(result.satisfied, false, "NFR-REL-04 requires a primary-journey integration test")
	})

	it("is not satisfied by some other integration test", () => {
		const result = evaluateIntegrationTest(config, [
			"lib/features/onboarding/presentation/screens/welcome_screen.dart",
			"integration_test/settings_test.dart",
		])
		assert.equal(result.satisfied, false)
	})

	it("is satisfied by the primary-journey test", () => {
		const result = evaluateIntegrationTest(config, [
			"lib/features/onboarding/presentation/screens/welcome_screen.dart",
			"integration_test/primary_journey_test.dart",
		])
		assert.equal(result.satisfied, true)
		assert.equal(result.primary.length, 1)
	})

	it("the template onboarding screen does not arm it", () => {
		const result = evaluateIntegrationTest(config, [
			"lib/features/onboarding/presentation/screens/onboarding_screen.dart",
		])
		assert.equal(result.required, false, "R-12 template scaffolding is not the primary journey")
	})

	it("a failing integration gate fails the whole coverage gate", () => {
		const full = readJson(COVERAGE_GATE_PATH)
		const result = evaluateCoverage({
			lcov: "",
			config: { ...full, floor: 0 },
			files: ["lib/features/onboarding/presentation/screens/welcome_screen.dart"],
		})
		assert.equal(result.passed, false)
	})
})

// ---------------------------------------------------------------- SBOM + dependency pinning

describe("TC-REL-1-18 — SBOM generation and dependency pinning (TS-07, HRD-2 hook)", () => {
	const lock = [
		"# Generated by pub",
		"packages:",
		"  dio:",
		"    dependency: 'direct main'",
		"    description:",
		"      name: dio",
		'      sha256: "abc123"',
		'      url: "https://pub.dev"',
		"    source: hosted",
		'    version: "5.7.0"',
		"  internal_widgets:",
		"    dependency: transitive",
		"    description:",
		"      path: '.'",
		'      ref: main',
		'      resolved-ref: "0123456789abcdef0123456789abcdef01234567"',
		'      url: "https://github.com/example/internal_widgets.git"',
		"    source: git",
		'    version: "1.2.0"',
		"sdks:",
		'  dart: ">=3.12.0 <4.0.0"',
	].join("\n")

	it("parses the lockfile into packages and sdk constraints", () => {
		const { packages, sdks } = parsePubspecLock(lock)
		assert.equal(packages.length, 2)
		assert.equal(packages[0].name, "dio")
		assert.equal(packages[0].version, "5.7.0")
		assert.equal(packages[0].description.sha256, "abc123")
		assert.equal(sdks.dart, ">=3.12.0 <4.0.0")
	})

	it("emits CycloneDX with a purl and hash per component", () => {
		const sbom = buildSbom({ lock, appName: "mobile", appVersion: "1.0.0", serialNumber: "urn:uuid:x" })
		assert.equal(sbom.bomFormat, "CycloneDX")
		assert.equal(sbom.components.length, 2)
		assert.equal(sbom.components[0].purl, "pkg:pub/dio@5.7.0")
		assert.deepEqual(sbom.components[0].hashes, [{ alg: "SHA-256", content: "abc123" }])
		assert.equal(sbom.components[0].scope, "required", "direct dependencies are required scope")
	})

	it("carries no timestamp, so identical inputs produce an identical document", () => {
		const first = buildSbom({ lock, appName: "m", appVersion: "1", serialNumber: "urn:uuid:x" })
		const second = buildSbom({ lock, appName: "m", appVersion: "1", serialNumber: "urn:uuid:x" })
		assert.deepEqual(first, second)
		assert.equal(JSON.stringify(first).includes("timestamp"), false)
	})

	it("accepts a fully pinned dependency set", () => {
		const audit = auditLock(lock)
		assert.equal(audit.reproducible, true)
		assert.equal(audit.unpinned.length, 0)
	})

	it("flags a hosted package with no sha256", () => {
		const audit = auditLock(lock.replace('      sha256: "abc123"\n', ""))
		assert.equal(audit.reproducible, false)
		assert.match(audit.unpinned[0].reason, /sha256/)
	})

	it("flags a git dependency without a resolved commit", () => {
		const audit = auditLock(lock.replace(/resolved-ref: "[0-9a-f]+"/, 'resolved-ref: ""'))
		assert.equal(audit.reproducible, false)
		assert.match(audit.unpinned[0].reason, /resolved commit/)
	})

	it("flags a path dependency, which resolves against the build machine", () => {
		const audit = auditLock(lock.replace("    source: git", "    source: path"))
		assert.equal(audit.reproducible, false)
		assert.match(audit.unpinned[0].reason, /build machine/)
	})

	it("hands non-pub.dev components to HRD-2's dependency scan", () => {
		const audit = auditLock(lock)
		assert.deepEqual(
			audit.outsidePubDev.map(pkg => pkg.name),
			["internal_widgets"]
		)
	})

	it("the repository's own lockfile is fully pinned", () => {
		const audit = auditLock(readFileSync(join(MOBILE_DIR, "pubspec.lock"), "utf8"))
		assert.equal(
			audit.reproducible,
			true,
			`unpinned: ${audit.unpinned.map(entry => `${entry.pkg.name} (${entry.reason})`).join(", ")}`
		)
		assert.ok(audit.packages.length > 0)
	})
})

// ---------------------------------------------------------------- TS-07 / D-07 distribution

describe("TC-REL-1-19 — Google Play internal distribution (TS-07, D-07)", () => {
	// A throwaway key generated for this test only. It signs nothing outside this process.
	const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 })
	const serviceAccount = {
		type: "service_account",
		client_email: "release@qlegal.iam.gserviceaccount.com",
		private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
	}

	it("rejects a key that is not a service account", () => {
		assert.throws(
			() => parseServiceAccount(JSON.stringify({ type: "authorized_user", client_email: "a", private_key: "b" })),
			/not a service account/
		)
	})

	it("rejects malformed or incomplete credentials", () => {
		assert.throws(() => parseServiceAccount("{"), /not valid JSON/)
		assert.throws(() => parseServiceAccount(JSON.stringify({ type: "service_account" })), /client_email/)
	})

	it("signs an assertion scoped to androidpublisher and bounded in time", () => {
		const assertion = createJwtAssertion(serviceAccount, { now: 1_700_000_000_000 })
		const [, payload] = assertion.split(".")
		const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"))
		assert.equal(claims.iss, serviceAccount.client_email)
		assert.equal(claims.scope, "https://www.googleapis.com/auth/androidpublisher")
		assert.equal(claims.iat, 1_700_000_000)
		assert.equal(claims.exp - claims.iat, 3600)
		assert.equal(assertion.split(".").length, 3)
	})

	it("releases to the internal track as completed, not as a draft", () => {
		const payload = internalTrackPayload({ versionCodes: [42], releaseName: "staging-7" })
		assert.equal(payload.track, "internal")
		assert.equal(payload.releases[0].status, "completed")
		assert.deepEqual(payload.releases[0].versionCodes, ["42"])
	})

	it("truncates release notes to the field limit rather than failing the upload", () => {
		const payload = internalTrackPayload({ versionCodes: [1], notes: "x".repeat(900) })
		assert.equal(payload.releases[0].releaseNotes[0].text.length, 500)
	})

	it("opens an edit, uploads, sets the track and commits — in that order", async () => {
		const calls = []
		const fetchImpl = async (url, options) => {
			calls.push(`${options.method} ${url.replace(/^https:\/\/[^/]+/, "")}`)
			const body = url.includes("uploadType=media") ? { versionCode: 91 } : { id: "edit-1" }
			return { ok: true, status: 200, json: async () => body }
		}

		const result = await publishBundle({
			packageName: "ph.example.app",
			bundle: Buffer.from("aab"),
			releaseName: "rc-1",
			accessToken: "token",
			fetchImpl,
		})

		assert.deepEqual(calls, [
			"POST /androidpublisher/v3/applications/ph.example.app/edits",
			"POST /upload/androidpublisher/v3/applications/ph.example.app/edits/edit-1/bundles?uploadType=media",
			"PUT /androidpublisher/v3/applications/ph.example.app/edits/edit-1/tracks/internal",
			"POST /androidpublisher/v3/applications/ph.example.app/edits/edit-1:commit",
		])
		assert.equal(result.versionCode, 91)
	})

	it("never reports success on a failed API call", async () => {
		const fetchImpl = async () => ({ ok: false, status: 403, text: async () => "no access" })
		await assert.rejects(
			publishBundle({
				packageName: "ph.example.app",
				bundle: Buffer.from("aab"),
				accessToken: "token",
				fetchImpl,
			}),
			/Opening a Play edit failed — HTTP 403/
		)
	})

	it("does not commit when the upload fails", async () => {
		const calls = []
		const fetchImpl = async (url, options) => {
			calls.push(url)
			if (url.includes("uploadType=media"))
				return { ok: false, status: 400, text: async () => "bad bundle" }
			return { ok: true, status: 200, json: async () => ({ id: "edit-1" }) }
		}
		await assert.rejects(
			publishBundle({
				packageName: "ph.example.app",
				bundle: Buffer.from("aab"),
				accessToken: "token",
				fetchImpl,
			}),
			/Uploading the app bundle failed/
		)
		assert.equal(
			calls.some(url => url.endsWith(":commit")),
			false,
			"an uncommitted edit leaves the internal track untouched"
		)
	})
})

// ---------------------------------------------------------------- pipeline configuration

describe("TC-REL-1-20 — the pipeline itself (TS-06, TS-07)", () => {
	const workflow = name => readFileSync(join(REPO_ROOT, ".github", "workflows", name), "utf8")
	const ci = workflow("mobile-ci.yml")
	const release = workflow("mobile-release.yml")
	const pinnedVersion = readFileSync(join(MOBILE_DIR, ".flutter-version"), "utf8").trim()

	it("pins one Flutter version, and both workflows agree with .flutter-version", () => {
		for (const [name, contents] of [
			["mobile-ci.yml", ci],
			["mobile-release.yml", release],
		]) {
			const pinned = /FLUTTER_VERSION:\s*"([^"]+)"/.exec(contents)?.[1]
			assert.equal(pinned, pinnedVersion, `${name} pins a different Flutter version`)
		}
	})

	it("resolves dependencies with --enforce-lockfile, never a fresh resolution", () => {
		for (const contents of [ci, release]) {
			assert.match(contents, /flutter pub get --enforce-lockfile/)
			assert.doesNotMatch(contents, /flutter pub get\s*$/m)
		}
	})

	it("selects JDK 21 for every Android build (D-01 finding E-01)", () => {
		for (const contents of [ci, release]) {
			assert.match(contents, /JAVA_HOME_21_X64/)
		}
	})

	it("runs every quality gate before any build job", () => {
		for (const gate of [
			"analyzer-gate.mjs",
			"coverage-gate.mjs",
			"release-gate.mjs",
			"sbom.mjs",
			"dart format --output=none --set-exit-if-changed",
		]) {
			assert.ok(ci.includes(gate), `mobile-ci.yml does not run ${gate}`)
		}
		assert.match(ci, /needs: gates/)
	})

	it("proves configuration injection for every environment (TS-08)", () => {
		assert.match(ci, /for env in dev staging production/)
		assert.match(ci, /--dart-define-from-file="config\/\$env\.json"/)
	})

	it("builds every release artifact against an injected environment file", () => {
		// A build that forgets the define silently compiles the development defaults into a
		// production artifact, so every `flutter build` is checked, not just the first one.
		const lines = release.split("\n")
		const builds = lines.flatMap((line, index) => (/flutter build /.test(line) ? [index] : []))
		assert.ok(builds.length >= 3, "expected android bundle, apk and ios builds")
		for (const index of builds) {
			const command = lines.slice(index, index + 5).join("\n")
			assert.match(
				command,
				/--dart-define-from-file|"\$\{ARGS\[@\]\}"/,
				`unparameterised build at line ${index + 1}: ${lines[index].trim()}`
			)
		}
		assert.match(release, /dart-define-from-file="config\/\$\{BUILD_ENVIRONMENT\}\.json"/)
	})

	it("scans every shipped artifact for secrets (TS-08)", () => {
		assert.match(ci, /release-gate\.mjs \\\n\s+--artifact/)
		assert.ok(release.includes("--artifact apps/mobile/build/app/outputs/bundle/release/app-release.aab"))
	})

	it("carries no credential literal — every secret is a reference", () => {
		const credentialAssignments = contents =>
			contents.match(
				/^\s+[A-Z_]*(KEYSTORE|PASSWORD|CERTIFICATE|PRIVATE_KEY|SERVICE_ACCOUNT)[A-Z_]*:\s*(.+)$/gm
			) ?? []

		const releaseAssignments = credentialAssignments(release)
		assert.ok(releaseAssignments.length > 0, "expected the release lane to declare signing inputs")
		for (const line of releaseAssignments) {
			assert.match(
				line,
				/\$\{\{\s*secrets\./,
				`credential not sourced from the secret store: ${line.trim()}`
			)
		}

		assert.deepEqual(
			credentialAssignments(ci),
			[],
			"the quality lane needs no credential, so it must not be handed one"
		)
	})

	it("fails a distribution request that cannot be honoured, and only then", () => {
		assert.match(release, /Distribution requested but not possible/)
		assert.match(release, /if: env\.DISTRIBUTE == 'true' &&/)
		assert.match(release, /A-13/, "the message must name the blocking access item")
	})
})

describe("TC-REL-1-21 — Android release signing (TS-07, TS-08)", () => {
	const gradle = readFileSync(join(MOBILE_DIR, "android/app/build.gradle.kts"), "utf8")

	it("reads signing material from key.properties or the environment, never from source", () => {
		assert.match(gradle, /ANDROID_KEYSTORE_PASSWORD/)
		assert.match(gradle, /rootProject\.file\("key\.properties"\)/)
		assert.doesNotMatch(gradle, /storePassword\s*=\s*"/, "a literal password in the build file")
		assert.doesNotMatch(gradle, /keyPassword\s*=\s*"/)
	})

	it("keeps the TS-02 minimum SDK explicit", () => {
		assert.match(gradle, /minSdk\s*=\s*26/)
	})

	it("takes the application ID from the build, not from a Developer-chosen constant", () => {
		assert.match(gradle, /findProperty\("qlegalApplicationId"\)/)
	})

	it("refuses a release without signing material unless explicitly opted in (SHIP-4)", () => {
		// The old fallback only warned, at configuration time, where Flutter's output filter
		// hides it, so a debug-signed bundle reached Play and was rejected.
		assert.match(gradle, /throw GradleException\(/)
		assert.match(gradle, /findProperty\("allowDebugSignedRelease"\)/)
		assert.match(gradle, /packageRelease/)
		assert.match(gradle, /signReleaseBundle/)
		assert.match(gradle, /logger\.warn/)
		assert.match(gradle, /cannot be distributed/)
	})

	it("opts the CI lane in only when its preflight found no signing material (SHIP-4)", () => {
		const release = readFileSync(join(REPO_ROOT, ".github/workflows/mobile-release.yml"), "utf8")
		assert.match(
			release,
			/ORG_GRADLE_PROJECT_allowDebugSignedRelease: \$\{\{ needs\.preflight\.outputs\.android-signing != 'true' \}\}/
		)
	})
})

describe("SHIP-3 — a release build is a production build, and carries its config", () => {
	const good = {
		APP_ENV: "production",
		API_BASE_URL: "https://qlegal.quanbyit.com/api",
		GOOGLE_SERVER_CLIENT_ID: "1-server.apps.googleusercontent.com",
		GOOGLE_IOS_CLIENT_ID: "1-ios.apps.googleusercontent.com",
	}
	const staging = { API_BASE_URL: "https://merged-notarioph.quanbyit.com/api" }

	it("passes a releasable production config", () => {
		const report = new GateReport()
		checkProductionConfig(report, good, { "staging.json": staging })
		assert.deepEqual(report.failures, [])
	})

	it("fails empty Google client ids, one failure each", () => {
		const report = new GateReport()
		checkProductionConfig(report, { ...good, GOOGLE_SERVER_CLIENT_ID: "", GOOGLE_IOS_CLIENT_ID: " " })
		assert.equal(report.failures.length, 2)
		assert.ok(report.failures.every(f => /GOOGLE_(SERVER|IOS)_CLIENT_ID/.test(f.message)))
	})

	for (const url of [
		"http://10.0.2.2:3200/api",
		"http://localhost:3000/api",
		"https://stg-qlegal-docusign.quanbyit.com/api",
		"https://staging.notario.ph/api",
	]) {
		it(`fails a local or staging API host: ${url}`, () => {
			const report = new GateReport()
			checkProductionConfig(report, { ...good, API_BASE_URL: url })
			assert.ok(report.failures.length >= 1)
		})
	}

	it("fails a production host shared with another environment", () => {
		const report = new GateReport()
		checkProductionConfig(report, { ...good, API_BASE_URL: staging.API_BASE_URL }, { "staging.json": staging })
		assert.equal(report.failures.length, 1)
		assert.match(report.failures[0].message, /shares its API host/)
	})

	it("fails an APP_ENV that is not production", () => {
		const report = new GateReport()
		checkProductionConfig(report, { ...good, APP_ENV: "" })
		assert.equal(report.failures.length, 1)
	})

	it("the committed production.json carries the Google client ids (SHIP-2)", () => {
		// Was "NOT releasable yet (empty Google ids)", a tripwire for exactly this fix. The
		// ids are public client ids shared with staging; the backend must match (see PR).
		const report = new GateReport()
		const config = JSON.parse(readFileSync(join(MOBILE_DIR, "config/production.json"), "utf8"))
		checkProductionConfig(report, config)
		assert.ok(!report.failures.some(f => /GOOGLE_(SERVER|IOS)_CLIENT_ID/.test(f.message)))
	})

	it("passes a binary that carries the config's host", () => {
		const report = new GateReport()
		const bytes = Buffer.from("...https://qlegal.quanbyit.com/api...")
		checkArtifactCarriesConfig(report, [{ entry: "lib/arm64-v8a/libapp.so", bytes }], "qlegal.quanbyit.com", "/tmp/a.apk", "production")
		assert.deepEqual(report.failures, [])
	})

	it("fails a config-less binary, which carries only the development default", () => {
		const report = new GateReport()
		const bytes = Buffer.from("...http://10.0.2.2:3200/api...")
		checkArtifactCarriesConfig(report, [{ entry: "lib/arm64-v8a/libapp.so", bytes }], "qlegal.quanbyit.com", "/tmp/a.apk", "production")
		assert.equal(report.failures.length, 1)
	})

	it("fails an archive with no compiled Dart code to check", () => {
		const report = new GateReport()
		checkArtifactCarriesConfig(report, [], "qlegal.quanbyit.com", "/tmp/a.apk", "production")
		assert.equal(report.failures.length, 1)
	})

	it("reads the host out of API_BASE_URL", () => {
		assert.equal(apiHostOf(good), "qlegal.quanbyit.com")
		assert.equal(apiHostOf({ API_BASE_URL: "" }), null)
	})

	it("a tag push builds its tag family's environment; a manual run builds what it was asked for", () => {
		const release = readFileSync(join(REPO_ROOT, ".github/workflows/mobile-release.yml"), "utf8")
		assert.match(release, /- "mobile-v\*"\n/)
		assert.match(release, /- "mobile-stg-v\*"\n/)
		assert.match(release, /release-gate\.mjs --environment "\$BUILD_ENVIRONMENT"\n/)
		assert.equal((release.match(/--environment "\$BUILD_ENVIRONMENT"/g) ?? []).length, 4)
	})
})

describe("SHIP-3 — tag families: mobile-v* builds production, mobile-stg-v* builds staging", () => {
	const release = readFileSync(join(REPO_ROOT, ".github/workflows/mobile-release.yml"), "utf8")

	/**
	 * Evaluates the workflow's own `${{ }}` expression for [key] as GitHub would on a run with
	 * [inputs] and [ref]. Only the operators the expression uses (||, &&, startsWith, string
	 * literals) are supported; their truthiness matches GitHub's for strings and booleans.
	 */
	function evaluateEnv(key, { inputs = {}, ref }) {
		const line = release.match(new RegExp(`^  ${key}: \\$\\{\\{ (.+) \\}\\}$`, "m"))
		assert.ok(line, `mobile-release.yml has no top-level ${key} expression`)
		const startsWith = (a, b) => String(a ?? "").startsWith(String(b))
		return new Function("inputs", "github", "startsWith", `return (${line[1]})`)(inputs, { ref }, startsWith)
	}

	it("mobile-stg-v1.2.3 builds staging and distributes", () => {
		const ref = "refs/tags/mobile-stg-v1.2.3"
		assert.equal(evaluateEnv("BUILD_ENVIRONMENT", { ref }), "staging")
		assert.equal(evaluateEnv("DISTRIBUTE", { ref }), true)
		const report = new GateReport()
		checkTagEnvironment(report, ref, "staging")
		assert.deepEqual(report.failures, [])
	})

	it("mobile-v1.2.3 builds production and distributes", () => {
		const ref = "refs/tags/mobile-v1.2.3"
		assert.equal(evaluateEnv("BUILD_ENVIRONMENT", { ref }), "production")
		assert.equal(evaluateEnv("DISTRIBUTE", { ref }), true)
		const report = new GateReport()
		checkTagEnvironment(report, ref, "production")
		assert.deepEqual(report.failures, [])
	})

	it("a manual run builds what it was asked for and distributes only on request", () => {
		const ref = "refs/heads/mt/notario-mobile-qsign"
		assert.equal(evaluateEnv("BUILD_ENVIRONMENT", { ref, inputs: { environment: "staging", distribute: false } }), "staging")
		assert.equal(evaluateEnv("DISTRIBUTE", { ref, inputs: { environment: "staging", distribute: false } }), false)
		assert.equal(evaluateEnv("DISTRIBUTE", { ref, inputs: { environment: "production", distribute: true } }), true)
	})

	it("a mobile-v* tag with the staging config still fails", () => {
		const report = new GateReport()
		checkTagEnvironment(report, "refs/tags/mobile-v1.2.3", "staging")
		assert.equal(report.failures.length, 1)
		assert.match(report.failures[0].message, /mobile-v1\.2\.3 built against "staging", but this tag builds production/)
	})

	it("a mobile-stg-v* tag with the production config fails too", () => {
		const report = new GateReport()
		checkTagEnvironment(report, "refs/tags/mobile-stg-v1.2.3", "production")
		assert.equal(report.failures.length, 1)
	})

	it("maps refs to environments; anything that is not a release tag is unconstrained", () => {
		assert.equal(environmentForRef("refs/tags/mobile-stg-v2.0.0"), "staging")
		assert.equal(environmentForRef("refs/tags/mobile-v2.0.0"), "production")
		assert.equal(environmentForRef("refs/heads/dev"), null)
		assert.equal(environmentForRef(undefined), null)
		const report = new GateReport()
		checkTagEnvironment(report, "refs/heads/dev", "staging")
		checkTagEnvironment(report, undefined, "production")
		assert.deepEqual(report.failures, [])
	})

	it("staging.json points at stg-notario-qsign, and production.json still stays off it", () => {
		const read = name => JSON.parse(readFileSync(join(MOBILE_DIR, "config", name), "utf8"))
		const staging = read("staging.json")
		assert.equal(staging.APP_ENV, "staging")
		assert.equal(staging.API_BASE_URL, "https://stg-notario-qsign.quanbyit.com/api")
		assert.equal(staging.WEB_PORTAL_URL, "https://stg-notario-qsign.quanbyit.com")
		const report = new GateReport()
		checkProductionConfig(report, read("production.json"), { "staging.json": staging, "dev.json": read("dev.json") })
		assert.deepEqual(report.failures, [])
	})
})
