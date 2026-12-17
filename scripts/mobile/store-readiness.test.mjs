import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"

import { GateReport, checkAppleSignInWired } from "./release-gate.mjs"
import { MOBILE_DIR, REPO_ROOT } from "./lib/gates.mjs"

const withGoogle = {
	GOOGLE_SERVER_CLIENT_ID: "1-web.apps.googleusercontent.com",
	GOOGLE_IOS_CLIENT_ID: "1-ios.apps.googleusercontent.com",
}
const entitlement = "<dict><key>com.apple.developer.applesignin</key><array><string>Default</string></array></dict>"
const pubspec = "dependencies:\n  sign_in_with_apple: ^8.2.0\n"

const run = (config, entitlements, pubspecText) => {
	const report = new GateReport()
	checkAppleSignInWired(report, config, entitlements, pubspecText)
	return report
}

describe("Guideline 4.8 release gate", () => {
	it("passes when Google is offered and Sign in with Apple is wired", () => {
		const report = run(withGoogle, entitlement, pubspec)
		assert.equal(report.failures.length, 0)
		assert.equal(report.checks, 2)
	})

	it("fails when Google is offered and the entitlement is missing", () => {
		const report = run(withGoogle, "<dict/>", pubspec)
		assert.equal(report.failures.length, 1)
		assert.match(report.failures[0].message, /applesignin/)
	})

	it("fails when Google is offered and the plugin is not a dependency", () => {
		const report = run(withGoogle, entitlement, "dependencies:\n  google_sign_in: ^7.2.0\n")
		assert.equal(report.failures.length, 1)
		assert.match(report.failures[0].message, /sign_in_with_apple/)
	})

	it("asks nothing when the build does not offer Google (iOS needs both ids)", () => {
		assert.equal(run({ ...withGoogle, GOOGLE_IOS_CLIENT_ID: "" }, "<dict/>", "").checks, 0)
		assert.equal(run({}, "<dict/>", "").checks, 0)
	})
})

describe("the repository's own iOS store files", () => {
	const ios = join(MOBILE_DIR, "ios")
	const read = (...parts) => readFileSync(join(ios, ...parts), "utf8")

	it("wires Sign in with Apple for the production config as committed", () => {
		const production = JSON.parse(readFileSync(join(MOBILE_DIR, "config", "production.json"), "utf8"))
		const report = run(
			production,
			read("Runner", "Runner.entitlements"),
			readFileSync(join(MOBILE_DIR, "pubspec.yaml"), "utf8")
		)
		assert.deepEqual(report.failures, [])
		assert.equal(report.checks, 2, "production offers Google, so the gate must actually run")
	})

	it("declares non-exempt encryption false", () => {
		assert.match(read("Runner", "Info.plist"), /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/)
	})

	it("ships a privacy manifest that is in the Runner target's resources", () => {
		const manifest = read("Runner", "PrivacyInfo.xcprivacy")
		assert.match(manifest, /NSPrivacyAccessedAPICategoryUserDefaults/)
		assert.match(manifest, /<key>NSPrivacyTracking<\/key>\s*<false\/>/)
		const project = read("Runner.xcodeproj", "project.pbxproj")
		assert.match(project, /PrivacyInfo\.xcprivacy in Resources/)
	})

	it("signs every Runner configuration with the Quanby team and keeps the bundle id", () => {
		const project = read("Runner.xcodeproj", "project.pbxproj")
		const teams = [...project.matchAll(/DEVELOPMENT_TEAM = (\w+);/g)].map(match => match[1])
		assert.deepEqual(teams, ["CJFB43H22U", "CJFB43H22U", "CJFB43H22U"])
		assert.match(project, /PRODUCT_BUNDLE_IDENTIFIER = com\.quanbyit\.qlegal;/)
	})

	it("builds the iOS release job on Xcode 26", () => {
		const workflow = readFileSync(join(REPO_ROOT, ".github", "workflows", "mobile-release.yml"), "utf8")
		const ios = workflow.slice(workflow.indexOf("\n  ios:"))
		assert.match(ios, /runs-on: macos-15/)
		assert.doesNotMatch(ios, /macos-latest/)
		// macos-15 images carry several Xcodes; the job selects the newest Xcode 26 before any build.
		assert.match(ios, /name: Select Xcode 26[\s\S]*Xcode_26\*\.app[\s\S]*xcode-select -s/)
		assert.ok(ios.indexOf("Select Xcode 26") < ios.indexOf("Install the pinned Flutter SDK"))
	})
})
