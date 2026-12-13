import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const BACKEND_ROOT = join(__dirname, "..", "..")
const REPO_ROOT = join(BACKEND_ROOT, "..", "..")
const PRODUCTION_COMPOSE_PATH = join(REPO_ROOT, "docker-compose.production.yml")
const STAGING_COMPOSE_PATH = join(REPO_ROOT, "docker-compose.staging.yml")
const HOST_ENV_CONTRACT_PATH = join(REPO_ROOT, "docs", "deployment", "production-env-contract.md")
const LOAD_ENV_CONFIG_SCRIPT = join(__dirname, "__fixtures__", "load-env-config.ts")
const TSX_CLI = require.resolve("tsx/cli")

/**
 * Minimal valid production fixture for `@/config/env.config`. Whenever a new field in that
 * schema becomes required in production (no `.optional()`, or a `.refine` gated on
 * `NODE_ENV === "production"`), add it here too — the test below deletes each key in turn and
 * spawns a real boot attempt, so an entry that isn't truly required fails loudly.
 */
const VALID_PRODUCTION_ENV: Record<string, string> = {
	NODE_ENV: "production",
	CORS_ORIGINS: "https://qlegal.quanbyit.com",
	DATABASE_URL: "postgres://user:pass@host:5432/db",
	BETTER_AUTH_SECRET: "a-sufficiently-long-better-auth-secret-value",
	BETTER_AUTH_TRUSTED_ORIGINS: "https://qlegal.quanbyit.com",
	COMPLIANCE_EXPORT_SIGNING_KEY: "a-sufficiently-long-compliance-signing-key",
	DATA_ENCRYPTION_KEY: "a".repeat(64), // 32 bytes hex
	SC_NPN_LOOKUP_HASH_SECRET: "a-sufficiently-long-sc-npn-lookup-hash-secret",
}

/** Boots `env.config` in a real subprocess under the given (fully-replaced) env — no mocking. */
function bootEnvConfig(env: Record<string, string | undefined>): { ok: boolean; stderr: string } {
	// Node 26 warns about tsx's module.register() loader. This contract tests our
	// env schema, so suppress only that dependency warning and retain all other stderr.
	// tsx launches another Node process; NODE_OPTIONS also applies to that child.
	const result = spawnSync(process.execPath, [TSX_CLI, LOAD_ENV_CONFIG_SCRIPT], {
		cwd: BACKEND_ROOT,
		env: { ...env, NODE_OPTIONS: "--disable-warning=DEP0205" },
		encoding: "utf8",
	})
	return { ok: result.status === 0, stderr: result.stderr ?? "" }
}

describe("production env schema × compose wiring contract (CFG-7)", () => {
	it("boots cleanly with the full production fixture (sanity check)", () => {
		const { ok, stderr } = bootEnvConfig(VALID_PRODUCTION_ENV)
		expect({ ok, stderr }).toEqual({ ok: true, stderr: "" })
	}, 15_000)

	const requiredKeys = Object.keys(VALID_PRODUCTION_ENV).filter(key => key !== "NODE_ENV")

	it.each(requiredKeys)(
		"%s is actually enforced in production and reaches backend + file-scan-worker via compose (or is documented as a host-.env exception)",
		key => {
			const withoutKey = { ...VALID_PRODUCTION_ENV }
			delete withoutKey[key]

			// If this stops failing, the field is no longer required — update the fixture list above.
			const { ok } = bootEnvConfig(withoutKey)
			expect(ok).toBe(false)

			const productionCompose = readFileSync(PRODUCTION_COMPOSE_PATH, "utf8")
			const stagingCompose = readFileSync(STAGING_COMPOSE_PATH, "utf8")
			const hostEnvContract = readFileSync(HOST_ENV_CONTRACT_PATH, "utf8")

			const substitution = `\${${key}`
			const wiredInProduction = productionCompose.includes(substitution)
			const wiredInStaging = stagingCompose.includes(substitution)
			const documented = hostEnvContract.includes(key)

			expect({ key, wiredInProduction, wiredInStaging, documented }).toEqual({
				key,
				wiredInProduction: true,
				wiredInStaging: true,
				documented: true,
			})
		},
		15_000
	)
})

describe("Hyper Bot KYC forward env", () => {
	it("treats a blank URL and secret as unset so production still boots", () => {
		const { ok, stderr } = bootEnvConfig({
			...VALID_PRODUCTION_ENV,
			HYPERBOT_FORWARD_URL: "",
			HYPERBOT_WEBHOOK_SECRET: "   ",
		})
		expect({ ok, stderr }).toEqual({ ok: true, stderr: "" })
	}, 15_000)

	it("rejects a forward URL that is not a URL", () => {
		const { ok, stderr } = bootEnvConfig({
			...VALID_PRODUCTION_ENV,
			HYPERBOT_FORWARD_URL: "not a url",
		})
		expect(ok).toBe(false)
		expect(stderr).toContain("HYPERBOT_FORWARD_URL")
	}, 15_000)
})

describe("SC_NPN_LOOKUP_HASH_SECRET (T-007 re-review)", () => {
	it("refuses a production boot with a secret shorter than 32 characters", () => {
		const { ok, stderr } = bootEnvConfig({
			...VALID_PRODUCTION_ENV,
			SC_NPN_LOOKUP_HASH_SECRET: "x".repeat(31),
		})
		expect(ok).toBe(false)
		expect(stderr).toContain("SC_NPN_LOOKUP_HASH_SECRET")
	}, 15_000)

	it("stays optional in development", () => {
		const { SC_NPN_LOOKUP_HASH_SECRET: _omit, ...rest } = VALID_PRODUCTION_ENV
		const { ok, stderr } = bootEnvConfig({ ...rest, NODE_ENV: "development" })
		expect({ ok, stderr }).toEqual({ ok: true, stderr: "" })
	}, 15_000)
})
