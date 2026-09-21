import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
	checkAndroidCleartext,
	checkMergedManifest,
	checkBackupExclusion,
	checkIosAts,
	checkScreenshotMatrix,
	findInterpolatedDiagnostics,
	findNonSyntheticTestData,
	isSyntheticDomain,
} from "./hardening-gate.mjs"

const MANIFEST_OK = `<manifest><application
	android:networkSecurityConfig="@xml/network_security_config"
	android:allowBackup="false"
	android:dataExtractionRules="@xml/data_extraction_rules"/></manifest>`

const CONFIG_OK = `<network-security-config>
	<base-config cleartextTrafficPermitted="false">
		<trust-anchors><certificates src="system" /></trust-anchors>
	</base-config>
</network-security-config>`

describe("HRD-1 — SEC-01: cleartext and trust anchors", () => {
	it("passes the hardened pair", () => {
		assert.deepEqual(checkAndroidCleartext(MANIFEST_OK, CONFIG_OK), [])
	})

	it("catches the app-wide cleartext flag", () => {
		const problems = checkAndroidCleartext(
			MANIFEST_OK.replace("<application", '<application android:usesCleartextTraffic="true"'),
			CONFIG_OK
		)
		assert.equal(problems.length, 1)
		assert.match(problems[0], /usesCleartextTraffic/)
	})

	it("does not read its own explanatory comment as the offence", () => {
		const documented = `<manifest><!-- android:usesCleartextTraffic="true" was removed -->${MANIFEST_OK}</manifest>`
		assert.deepEqual(checkAndroidCleartext(documented, CONFIG_OK), [])
	})

	it("requires the base config to deny, not an allow-list of secure domains", () => {
		const allowList = CONFIG_OK.replace('cleartextTrafficPermitted="false"', "")
		assert.match(checkAndroidCleartext(MANIFEST_OK, allowList).join(" "), /base config/)
	})

	it("refuses a user trust anchor in release", () => {
		const withUserCa = CONFIG_OK.replace(
			'<certificates src="system" />',
			'<certificates src="system" /><certificates src="user" />'
		)
		assert.match(checkAndroidCleartext(MANIFEST_OK, withUserCa).join(" "), /user-installed CAs/)
	})

	it("ignores a commented-out user anchor", () => {
		const commented = CONFIG_OK.replace(
			'<certificates src="system" />',
			'<certificates src="system" /><!-- <certificates src="user" /> -->'
		)
		assert.deepEqual(checkAndroidCleartext(MANIFEST_OK, commented), [])
	})
})

describe("HRD-1 — SEC-01/04: the merged manifest is what ships", () => {
	it("skips silently when no build output exists", () => {
		assert.deepEqual(checkMergedManifest(null), [])
	})

	it("catches cleartext contributed by a library", () => {
		const problems = checkMergedManifest('<application android:usesCleartextTraffic="true"/>')
		assert.equal(problems.length, 1)
		assert.match(problems[0], /MERGED/)
		assert.match(problems[0], /tools:replace/, "the message must say how to fix it")
	})

	it("catches backup re-enabled by a library", () => {
		assert.match(checkMergedManifest('<application android:allowBackup="true"/>').join(" "), /MERGED/)
	})

	it("does not read a comment as the offence", () => {
		assert.deepEqual(
			checkMergedManifest('<!-- android:usesCleartextTraffic="true" was removed --><application/>'),
			[]
		)
	})

	it("passes the manifest this repo actually merges", () => {
		assert.deepEqual(
			checkMergedManifest('<application android:allowBackup="false" android:networkSecurityConfig="@xml/n"/>'),
			[]
		)
	})
})

describe("HRD-1 — SEC-01: iOS App Transport Security", () => {
	const ATS_OK = `<key>NSAppTransportSecurity</key><dict>
		<key>NSAllowsArbitraryLoads</key><false/>
		<key>NSAllowsArbitraryLoadsInWebContent</key><false/></dict>`

	it("passes an explicit, closed ATS", () => {
		assert.deepEqual(checkIosAts(ATS_OK), [])
	})

	it("catches a missing declaration", () => {
		assert.match(checkIosAts("<dict/>").join(" "), /does not state/)
	})

	it("catches arbitrary loads, including the web-content variant", () => {
		assert.match(
			checkIosAts(ATS_OK.replace("NSAllowsArbitraryLoads</key><false/>", "NSAllowsArbitraryLoads</key><true/>")).join(" "),
			/explicitly false/
		)
		assert.match(
			checkIosAts(
				ATS_OK.replace("NSAllowsArbitraryLoadsInWebContent</key><false/>", "NSAllowsArbitraryLoadsInWebContent</key><true/>")
			).join(" "),
			/still arbitrary loads/
		)
	})
})

describe("HRD-1 — SEC-04: backup exclusion", () => {
	it("requires both API generations", () => {
		assert.deepEqual(checkBackupExclusion(MANIFEST_OK), [])
		assert.match(
			checkBackupExclusion(MANIFEST_OK.replace('android:allowBackup="false"', "")).join(" "),
			/allowBackup/
		)
		assert.match(
			checkBackupExclusion(MANIFEST_OK.replace('android:dataExtractionRules="@xml/data_extraction_rules"', "")).join(" "),
			/device transfer/
		)
	})
})

describe("HRD-1 — SEC-03: diagnostics", () => {
	it("catches an interpolated log and leaves a constant one alone", () => {
		const files = [
			{ path: "lib/a.dart", source: "void f() { print('user is $email'); }" },
			{ path: "lib/b.dart", source: "void f() { print('started'); }" },
		]
		assert.deepEqual(findInterpolatedDiagnostics(files), ["lib/a.dart:1"])
	})

	it("catches developer.log with a body in it", () => {
		const files = [{ path: "lib/c.dart", source: "developer.log('data=$body');" }]
		assert.equal(findInterpolatedDiagnostics(files).length, 1)
	})

	it("allows the redacting facade and exempts the facade's own file", () => {
		const files = [
			{ path: "lib/d.dart", source: "QDiagnostics.log('status=$code', name: 'x');" },
			{ path: "lib/core/security/diagnostics.dart", source: "print(LogRedaction.apply('$m'));" },
		]
		assert.deepEqual(findInterpolatedDiagnostics(files), [])
	})

	it("does not police tests", () => {
		assert.deepEqual(
			findInterpolatedDiagnostics([{ path: "test/x_test.dart", source: "print('$x');" }]),
			[]
		)
	})
})

describe("HRD-1 — SEC-06: the matrix and its document agree", () => {
	const SOURCE = "id: 'id_capture',\nid: 'liveness',"

	it("passes when every coded surface is published with its gaps", () => {
		assert.deepEqual(
			checkScreenshotMatrix(SOURCE, "| id_capture | ... | | liveness | ... | documented gap: iOS"),
			[]
		)
	})

	it("catches a surface protected in code but absent from the document", () => {
		assert.match(checkScreenshotMatrix(SOURCE, "id_capture — gap").join(" "), /liveness/)
	})

	it("requires the gaps SEC-06 asks for", () => {
		assert.match(checkScreenshotMatrix(SOURCE, "id_capture liveness").join(" "), /gaps to be documented/)
	})
})

describe("HRD-1 — SEC-14: synthetic test data", () => {
	it("treats example.<anything> and the reserved TLDs as synthetic", () => {
		for (const domain of ["example.com", "example.ph", "example.co.uk", "b.test", "localhost", "x.invalid"]) {
			assert.equal(isSyntheticDomain(domain), true, domain)
		}
		for (const domain of ["email.com", "gmail.com", "qlegal.ph"]) {
			assert.equal(isSyntheticDomain(domain), false, domain)
		}
	})

	it("flags a registrable domain in a fixture", () => {
		const found = findNonSyntheticTestData([
			{ path: "test/a_test.dart", source: "const e = 'juan@gmail.com';" },
		])
		assert.equal(found.length, 1)
		assert.match(found[0], /gmail\.com/)
	})

	it("exempts a catalogue address only when it is actually in the catalogue", () => {
		const files = [{ path: "test/a_test.dart", source: "'... juan@email.com.'" }]
		assert.deepEqual(findNonSyntheticTestData(files, '"x": "juan@email.com."'), [])
		assert.equal(
			findNonSyntheticTestData(files, "").length,
			1,
			"an exemption that does not check the catalogue is an allow-list of one string"
		)
	})

	it("ignores lib/ — this rule is about fixtures", () => {
		assert.deepEqual(
			findNonSyntheticTestData([{ path: "lib/a.dart", source: "'juan@gmail.com'" }]),
			[]
		)
	})
})
