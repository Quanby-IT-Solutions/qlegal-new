/**
 * Tests for the AUTH-1 secure-storage audit.
 *
 * Run: pnpm mobile:gates:test
 */
import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"

import { collectDartFiles } from "./design-token-gate.mjs"
import {
	CLIENT_PATH,
	CONFIG_DIR,
	VAULT_DOORS,
	bearerTransportIsHeld,
	evaluate,
	findCleartextEnvironments,
	findCredentialsInPreferences,
	findFileBackedCredentialStores,
	findUndeclaredVaultDoors,
} from "./secure-storage-audit.mjs"

const realConfigs = () =>
	Object.fromEntries(
		readdirSync(CONFIG_DIR)
			.filter(name => name.endsWith(".json"))
			.map(name => [name, readFileSync(join(CONFIG_DIR, name), "utf8")])
	)

const realInputs = () => ({
	files: collectDartFiles({ excludeDirs: [] }),
	configs: realConfigs(),
	clientSource: readFileSync(CLIENT_PATH, "utf8"),
})

describe("AUTH-1 — SEC-04: no credentials on the filesystem", () => {
	it("flags the exact shape R-17 had", () => {
		assert.deepEqual(
			findFileBackedCredentialStores([
				{
					path: "lib/services/api/api_client.dart",
					source: "PersistCookieJar(storage: FileStorage('${dir.path}/.cookies/'))",
				},
			]),
			["lib/services/api/api_client.dart"]
		)
	})

	it("ignores a comment describing the defect that was removed", () => {
		assert.deepEqual(
			findFileBackedCredentialStores([
				{ path: "lib/x.dart", source: "// This was a PersistCookieJar; it is gone." },
			]),
			[]
		)
	})

	it("the repo has none — R-17 is closed", () => {
		assert.deepEqual(findFileBackedCredentialStores(collectDartFiles({ excludeDirs: [] })), [])
	})
})

describe("AUTH-1 — SEC-02: no session material in preferences", () => {
	it("flags a credential-shaped preference key", () => {
		const found = findCredentialsInPreferences([
			{
				path: "lib/x.dart",
				source: "final SharedPreferences p; p.setString('session_token', v);",
			},
		])
		assert.equal(found.length, 1)
	})

	it("leaves ordinary preferences alone", () => {
		assert.deepEqual(
			findCredentialsInPreferences([
				{ path: "lib/x.dart", source: "SharedPreferences; p.setBool('feedback_haptic', true);" },
			]),
			[]
		)
	})

	it("the repo keeps none there", () => {
		assert.deepEqual(findCredentialsInPreferences(collectDartFiles({ excludeDirs: [] })), [])
	})
})

describe("AUTH-1 — SEC-02: the vault has few, named doors", () => {
	it("flags an undeclared file reaching the vault", () => {
		assert.deepEqual(
			findUndeclaredVaultDoors([
				{ path: "lib/features/x/repo.dart", source: "import 'package:flutter_secure_storage/x.dart';" },
			]),
			["lib/features/x/repo.dart"]
		)
	})

	it("the repo's doors are exactly the declared set", () => {
		assert.deepEqual(findUndeclaredVaultDoors(collectDartFiles({ excludeDirs: [] })), [])
		// A count, not a list: the point of SEC-02 is that a new door is a decision someone
		// makes on purpose, and a bare `deepEqual` above would let one be added silently by
		// anyone editing the array. Raising this number is the deliberate act.
		assert.equal(VAULT_DOORS.length, 6)
	})
})

describe("AUTH-1 — SEC-01: TLS on every shipped environment", () => {
	it("flags cleartext in staging or production", () => {
		assert.deepEqual(
			findCleartextEnvironments({
				"production.json": JSON.stringify({ APP_ENV: "production", API_BASE_URL: "http://x/api" }),
			}),
			["production.json → http://x/api"]
		)
	})

	it("exempts the development loopback, where no real credential exists", () => {
		assert.deepEqual(
			findCleartextEnvironments({
				"dev.json": JSON.stringify({ APP_ENV: "development", API_BASE_URL: "http://10.0.2.2:3080/api" }),
			}),
			[]
		)
	})

	it("flags an unparseable config rather than skipping it", () => {
		assert.deepEqual(findCleartextEnvironments({ "bad.json": "{" }), ["bad.json (unparseable)"])
	})

	it("the repo's shipped environments are all TLS", () => {
		assert.deepEqual(findCleartextEnvironments(realConfigs()), [])
	})
})

describe("AUTH-1 — Sec. 3.5: the bearer transport stays unimplemented", () => {
	it("notices when it has been implemented", () => {
		assert.equal(bearerTransportIsHeld("AuthClient authClient(Ref ref) => BearerAuthClient();"), false)
	})

	it("the repo still holds it", () => {
		assert.equal(bearerTransportIsHeld(readFileSync(CLIENT_PATH, "utf8")), true)
	})
})

describe("AUTH-1 — the repo passes its own audit", () => {
	it("clean against the real inputs", () => {
		const result = evaluate(realInputs())
		assert.equal(result.clean, true, JSON.stringify(result, null, 2))
	})
})
