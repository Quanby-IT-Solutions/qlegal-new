#!/usr/bin/env node
/**
 * ios-manual-signing.mjs — switches the Runner target to manual signing in the CI checkout.
 *
 * Developers keep Automatic signing (the committed project is untouched). CI has no Apple ID,
 * so the release lane runs this on its own throwaway checkout before `flutter build ipa`:
 *
 *   node scripts/mobile/ios-manual-signing.mjs --team <TEAM_ID> --profile "<profile name>"
 *
 * Only build configurations that name Runner/Runner.entitlements are edited, which is the Runner
 * target and nothing else — RunnerTests and the project-level configurations stay as committed.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import { MOBILE_DIR } from "./lib/gates.mjs"

const RUNNER_MARKER = "CODE_SIGN_ENTITLEMENTS = Runner/Runner.entitlements;"
const REPLACED = /^\t+(DEVELOPMENT_TEAM|CODE_SIGN_STYLE|PROVISIONING_PROFILE_SPECIFIER|PROVISIONING_PROFILE|"?CODE_SIGN_IDENTITY(\[sdk=iphoneos\*\])?"?) = .*;\n/gm

export function applyManualSigning(pbxproj, { team, profile }) {
	if (!/^[A-Z0-9]{10}$/.test(team)) throw new Error("--team must be a 10-character Apple team id")
	if (!profile || /["\\\n]/.test(profile)) throw new Error("--profile must be a plain profile name")

	let edited = 0
	const result = pbxproj.replace(
		/(\t+)buildSettings = \{\n([\s\S]*?)(\t+)\};/g,
		(block, _open, body, close) => {
			if (!body.includes(RUNNER_MARKER)) return block
			edited++
			const indent = "\t\t\t\t"
			const kept = body.replace(REPLACED, "")
			const added = [
				`CODE_SIGN_STYLE = Manual;`,
				`DEVELOPMENT_TEAM = ${team};`,
				`CODE_SIGN_IDENTITY = "Apple Distribution";`,
				`"CODE_SIGN_IDENTITY[sdk=iphoneos*]" = "Apple Distribution";`,
				`PROVISIONING_PROFILE_SPECIFIER = "${profile}";`,
			]
				.map(line => `${indent}${line}\n`)
				.join("")
			return `${_open}buildSettings = {\n${kept}${added}${close}};`
		}
	)
	if (edited === 0) throw new Error("No Runner build configuration found; refusing to continue unsigned")
	return { pbxproj: result, edited }
}

function main() {
	const arg = name => {
		const at = process.argv.indexOf(name)
		return at === -1 ? "" : (process.argv[at + 1] ?? "")
	}
	const path = join(MOBILE_DIR, "ios", "Runner.xcodeproj", "project.pbxproj")
	const { pbxproj, edited } = applyManualSigning(readFileSync(path, "utf8"), {
		team: arg("--team"),
		profile: arg("--profile"),
	})
	writeFileSync(path, pbxproj)
	console.log(`Runner switched to manual signing in ${edited} build configurations.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
