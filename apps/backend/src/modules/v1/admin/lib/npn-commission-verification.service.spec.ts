import { createHash, createHmac } from "node:crypto"
import { ORPCError } from "@orpc/server"

import { ScLookupError } from "@/services/sc-registry/sc-npn-lookup"
import { env } from "@/config/env.config"

import {
	maskedPairHash,
	NpnCommissionVerificationService,
	type NpnLookupDeps,
} from "./npn-commission-verification.service"

const mockDb = { insert: jest.fn(), update: jest.fn(), delete: jest.fn(), select: jest.fn() }

jest.mock("@/common/database/database.client", () => ({
	get db() {
		return mockDb
	},
}))
jest.mock("@/config/env.config", () => ({
	env: {
		SC_NPN_LOOKUP_UPSTREAM_PER_MINUTE: 30,
		SUPREME_COURT_API_URL: "https://sc.test.invalid",
		SC_NPN_LOOKUP_HASH_SECRET: "test-dummy-sc-npn-hash-secret",
	},
}))
jest.mock("@/services/sc-registry/sc-npn-lookup", () => {
	const actual = jest.requireActual("@/services/sc-registry/sc-npn-lookup")
	return {
		...actual,
		lookupScCommissionStatusPair: jest.fn(() => {
			throw new Error("the live SC lookup must never run in tests")
		}),
		scLookupEnvironmentKey: () => "https://sc.test.invalid",
		supremeCourtEnvironmentLabel: () => "staging",
	}
})

/** A sliding window that really counts, like the shipped one, and throws its 429. */
function rateLimiter() {
	const hits = new Map<string, number>()
	return {
		hits,
		check: jest.fn(async (key: string, opts: { limit: number; message: string }) => {
			const next = (hits.get(key) ?? 0) + 1
			hits.set(key, next)
			if (next > opts.limit) throw new ORPCError("TOO_MANY_REQUESTS", { message: opts.message })
		}),
	}
}

const NOW = new Date("2026-11-17T01:52:00.000Z")

function build(overrides: Partial<NpnLookupDeps> = {}) {
	const limiter = rateLimiter()
	const audits: Record<string, unknown>[] = []
	let clock = NOW.getTime()
	const deps: NpnLookupDeps = {
		lookup: jest.fn(async () => ({ kind: "status", normalizedStatus: "active" }) as const),
		resolveStoredRolls: jest.fn(async () => ["65432"]),
		insertAudit: jest.fn(async row => {
			audits.push(row as Record<string, unknown>)
		}),
		now: () => new Date(clock),
		...overrides,
	}
	const service = new NpnCommissionVerificationService(limiter as never, deps)
	return { service, deps, limiter, audits, advance: (ms: number) => (clock += ms) }
}

async function errorOf(promise: Promise<unknown>) {
	try {
		await promise
	} catch (error) {
		return error as ORPCError<string, unknown>
	}
	throw new Error("expected a rejection")
}

describe("NpnCommissionVerificationService", () => {
	it("uses the one stored Roll and returns only the status and checked time", async () => {
		const { service, deps } = build()
		await expect(service.verify({ npn: "NPN-2025-012345" }, "sa_1")).resolves.toEqual({
			kind: "verified_status",
			scStatus: "active",
			checkedAt: NOW.toISOString(),
		})
		expect(deps.lookup).toHaveBeenCalledWith({ npn: "NPN-2025-012345", rollNo: "65432" })
	})

	it.each([
		["no stored Roll", []],
		["a blank Roll", [""]],
		["conflicting Rolls", ["65432", "11111"]],
	])("asks for the Roll on %s, without calling SC", async (_label, rolls) => {
		const { service, deps, audits } = build({ resolveStoredRolls: jest.fn(async () => rolls) })
		await expect(service.verify({ npn: "2019-12" }, "sa_1")).resolves.toEqual({
			kind: "needs_roll",
		})
		expect(deps.lookup).not.toHaveBeenCalled()
		expect(audits[0]!.payload).toMatchObject({ outcome: "needs_roll", rollSource: "none" })
	})

	it("treats the same Roll written two ways as one", async () => {
		const { service } = build({ resolveStoredRolls: jest.fn(async () => ["RN-065432", "65432"]) })
		await expect(service.verify({ npn: "2019-12" }, "sa_1")).resolves.toMatchObject({
			kind: "verified_status",
		})
	})

	it("uses a typed Roll without reading stored ones", async () => {
		const { service, deps } = build()
		await service.verify({ npn: "2019-12", rollNo: "777" }, "sa_1")
		expect(deps.resolveStoredRolls).not.toHaveBeenCalled()
		expect(deps.lookup).toHaveBeenCalledWith({ npn: "2019-12", rollNo: "777" })
	})

	it("returns invalid_pair and unknown as their own answers", async () => {
		const invalid = build({ lookup: jest.fn(async () => ({ kind: "invalid_pair" }) as const) })
		await expect(invalid.service.verify({ npn: "2019-12" }, "sa_1")).resolves.toEqual({
			kind: "invalid_pair",
			checkedAt: NOW.toISOString(),
		})
		const unknown = build({ lookup: jest.fn(async () => ({ kind: "unknown" }) as const) })
		await expect(unknown.service.verify({ npn: "2019-12" }, "sa_1")).resolves.toEqual({
			kind: "unknown",
			checkedAt: NOW.toISOString(),
		})
	})

	it("caches validated answers for 60 s, but never unknown", async () => {
		const { service, deps, advance } = build()
		await service.verify({ npn: "2019-12" }, "sa_1")
		await service.verify({ npn: "2019-12" }, "sa_1")
		expect(deps.lookup).toHaveBeenCalledTimes(1)
		advance(61_000)
		await service.verify({ npn: "2019-12" }, "sa_1")
		expect(deps.lookup).toHaveBeenCalledTimes(2)

		const unknown = build({ lookup: jest.fn(async () => ({ kind: "unknown" }) as const) })
		await unknown.service.verify({ npn: "2019-12" }, "sa_1")
		await unknown.service.verify({ npn: "2019-12" }, "sa_1")
		expect(unknown.deps.lookup).toHaveBeenCalledTimes(2)
	})

	it("refuses a second check from the same admin while one is in flight", async () => {
		let release!: () => void
		const lookup = jest.fn(
			() =>
				new Promise<{ kind: "status"; normalizedStatus: string }>(resolve => {
					release = () => resolve({ kind: "status", normalizedStatus: "active" })
				})
		)
		const { service } = build({ lookup })
		const first = service.verify({ npn: "2019-12" }, "sa_1")
		await new Promise(resolve => setImmediate(resolve))
		const second = await errorOf(service.verify({ npn: "2019-12" }, "sa_1"))
		expect(second.code).toBe("CONFLICT")
		expect(second.data).toEqual({ reason: "in_flight" })
		release()
		await expect(first).resolves.toMatchObject({ kind: "verified_status" })
	})

	it("allows 10 checks a minute per admin, then says when to retry", async () => {
		const { service } = build()
		for (let i = 0; i < 10; i++) await service.verify({ npn: "2019-12" }, "sa_1")
		const error = await errorOf(service.verify({ npn: "2019-12" }, "sa_1"))
		expect(error.code).toBe("TOO_MANY_REQUESTS")
		expect(error.data).toEqual({ retryAfterSeconds: 60 })
		// Another superadmin has their own budget.
		await expect(service.verify({ npn: "2019-12" }, "sa_2")).resolves.toBeDefined()
	})

	it.each([
		["timeout", new ScLookupError("timeout"), "TIMEOUT"],
		["unavailable", new ScLookupError("unavailable"), "SERVICE_UNAVAILABLE"],
		["rate_limited", new ScLookupError("rate_limited", 15), "TOO_MANY_REQUESTS"],
		["an unexpected error", new Error("boom"), "SERVICE_UNAVAILABLE"],
	])("maps %s to %s and audits the failure", async (_label, thrown, code) => {
		const { service, audits } = build({ lookup: jest.fn(async () => Promise.reject(thrown)) })
		const error = await errorOf(service.verify({ npn: "2019-12" }, "sa_1"))
		expect(error.code).toBe(code)
		expect(
			String(audits[0]!.payload && (audits[0]!.payload as { outcome: string }).outcome)
		).toMatch(/^error:/)
	})

	it("audits every check without the pair, a name or an SC body, and writes nothing else", async () => {
		const { service, audits } = build()
		await service.verify({ npn: "NPN-2025-012345" }, "sa_1")
		expect(audits).toHaveLength(1)
		expect(audits[0]).toMatchObject({
			actorUserId: "sa_1",
			eventType: "admin_enp_commission_certificate_npn_verified",
		})
		const payload = audits[0]!.payload as Record<string, unknown>
		expect(payload).toMatchObject({
			outcome: "verified_status:active",
			environment: "staging",
			rollSource: "stored",
		})
		expect(payload.pairHash).toMatch(/^[0-9a-f]{16}$/)
		const json = JSON.stringify(payload)
		expect(json).not.toContain("012345")
		expect(json).not.toContain("65432")
		// Read-only: no approval, revocation or SC status write.
		expect(mockDb.update).not.toHaveBeenCalled()
		expect(mockDb.insert).not.toHaveBeenCalled()
		expect(mockDb.delete).not.toHaveBeenCalled()
	})

	it("fails the call when its audit row can not be written", async () => {
		const { service } = build({ insertAudit: jest.fn(async () => Promise.reject(new Error("db"))) })
		await expect(service.verify({ npn: "2019-12" }, "sa_1")).rejects.toThrow("db")
	})

	describe("pairHash", () => {
		const mutableEnv = env as { SC_NPN_LOOKUP_HASH_SECRET?: string }
		const secret = "test-dummy-sc-npn-hash-secret"
		afterEach(() => {
			mutableEnv.SC_NPN_LOOKUP_HASH_SECRET = secret
		})

		it("is an HMAC with the server secret, not a plain hash of the pair", () => {
			const expected = createHmac("sha256", secret).update("NPN-1|RN-2").digest("hex").slice(0, 16)
			const plain = createHash("sha256").update("NPN-1|RN-2").digest("hex").slice(0, 16)
			expect(maskedPairHash("NPN-1", "RN-2")).toBe(expected)
			expect(maskedPairHash("NPN-1", "RN-2")).not.toBe(plain)
		})

		it("changes with the secret", () => {
			const first = maskedPairHash("NPN-1", null)
			mutableEnv.SC_NPN_LOOKUP_HASH_SECRET = "another-dummy-secret-value"
			expect(maskedPairHash("NPN-1", null)).not.toBe(first)
		})

		it("is left out when no secret is configured", async () => {
			mutableEnv.SC_NPN_LOOKUP_HASH_SECRET = undefined
			expect(maskedPairHash("NPN-1", "RN-2")).toBeNull()
			const { service, audits } = build()
			await service.verify({ npn: "NPN-2025-012345" }, "sa_1")
			expect((audits[0]!.payload as Record<string, unknown>).pairHash).toBeNull()
		})
	})
})
