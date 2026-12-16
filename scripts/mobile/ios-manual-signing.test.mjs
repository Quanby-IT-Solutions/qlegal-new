import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"

import { applyManualSigning } from "./ios-manual-signing.mjs"
import { MOBILE_DIR } from "./lib/gates.mjs"

const source = readFileSync(join(MOBILE_DIR, "ios", "Runner.xcodeproj", "project.pbxproj"), "utf8")
const options = { team: "ABCDE12345", profile: "NotarioPH App Store" }

describe("ios-manual-signing", () => {
	const { pbxproj, edited } = applyManualSigning(source, options)

	it("edits exactly the three Runner configurations", () => {
		assert.equal(edited, 3)
		assert.equal(pbxproj.match(/CODE_SIGN_STYLE = Manual;/g).length, 3)
		assert.equal(pbxproj.match(/PROVISIONING_PROFILE_SPECIFIER = "NotarioPH App Store";/g).length, 3)
		assert.equal(pbxproj.match(/DEVELOPMENT_TEAM = ABCDE12345;/g).length, 3)
		assert.equal(pbxproj.match(/CODE_SIGN_IDENTITY = "Apple Distribution";/g).length, 3)
	})

	it("leaves RunnerTests automatic and the bundle ids alone", () => {
		assert.equal(pbxproj.match(/CODE_SIGN_STYLE = Automatic;/g).length, 3, "the 3 RunnerTests configs")
		assert.match(pbxproj, /PRODUCT_BUNDLE_IDENTIFIER = com\.quanbyit\.qlegal;/)
		assert.match(pbxproj, /PRODUCT_BUNDLE_IDENTIFIER = com\.quanbyit\.qlegal\.RunnerTests;/)
	})

	it("is the only difference: every other line is unchanged", () => {
		const removed = source.split("\n").filter(line => !pbxproj.includes(line))
		assert.ok(removed.every(line => /DEVELOPMENT_TEAM = /.test(line)), removed.join("\n"))
	})

	it("refuses a bad team, a bad profile name, or a project with no Runner target", () => {
		assert.throws(() => applyManualSigning(source, { ...options, team: "bad" }))
		assert.throws(() => applyManualSigning(source, { ...options, profile: 'x"y' }))
		assert.throws(() => applyManualSigning("buildSettings = {\n\t\t\t};", options))
	})
})
