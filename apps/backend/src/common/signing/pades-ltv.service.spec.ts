/**
 * The host side of PAdES long-term validation: reading the environment,
 * sourcing the CRL, and — above all — doing nothing at all until a deployment
 * configures an authority.
 */

import "@/test-support/signing-spec-env"

import { CertificateError, HttpTimestampAuthority, type TimestampAuthority } from "@repo/signing"

import { env, signingTsaOutagePolicySchema, signingTsaTimeoutMsSchema } from "@/config/env.config"

import { PadesLtvService, TSA_FALLBACKS } from "./pades-ltv.service"
import type { SigningHostConfig } from "./signing-host.config"

type CrlSource = { issuingCaCrl: () => Promise<Uint8Array> }

class TestLtv extends PadesLtvService {
	public lastAuthority: { url: string; timeoutMs: number } | null = null

	constructor(
		private readonly host: SigningHostConfig,
		crl?: CrlSource
	) {
		super(crl as never)
	}

	protected override hostConfig(): SigningHostConfig {
		return this.host
	}

	protected override authority(url: string, timeoutMs: number): TimestampAuthority {
		this.lastAuthority = { url, timeoutMs }
		return { stamp: async () => ({ der: new Uint8Array([1]), genTime: null }) }
	}
}

const TSA_URL = "https://tsa.example.test/tsr"

describe("PadesLtvService, unconfigured", () => {
	it("reports itself unconfigured and hands out a pass-through archiver", () => {
		// The shipped default. A deployment that has not chosen an authority must
		// keep sealing exactly as it did before this existed.
		const service = new TestLtv({ nodeEnv: "test" })

		expect(service.configured()).toBe(false)
		expect(service.createArchiver({}).enabled).toBe(false)
		expect(service.createArchiver({}).level).toBe("B-B")
	})

	it("asks for no CRL, so the seal's prepare step stays off the pool", async () => {
		// Building the CRL reads the database. Doing it when no authority is
		// configured would spend a connection on material nothing will embed.
		let asked = 0
		const service = new TestLtv(
			{ nodeEnv: "test" },
			{
				issuingCaCrl: async () => {
					asked += 1
					return new Uint8Array([1])
				},
			}
		)

		expect(await service.revocationMaterial()).toEqual({ crls: [], note: null })
		expect(asked).toBe(0)
	})

	it("treats a blank URL as unset rather than as an endpoint", () => {
		const service = new TestLtv({ nodeEnv: "test", tsaUrl: "   " })

		expect(service.configured()).toBe(false)
		expect(service.createArchiver({}).enabled).toBe(false)
	})
})

describe("PadesLtvService, configured", () => {
	it("builds an authority at the configured URL and timeout", () => {
		const service = new TestLtv({
			nodeEnv: "test",
			tsaUrl: TSA_URL,
			tsaTimeoutMs: 1234,
			tsaOutagePolicy: "refuse",
		})

		expect(service.configured()).toBe(true)
		expect(service.createArchiver({}).enabled).toBe(true)
		expect(service.lastAuthority).toEqual({ url: TSA_URL, timeoutMs: 1234 })
	})

	it("embeds the CRL the public endpoint serves", async () => {
		// The same cached list, not a second one built from a second read.
		const crl = new Uint8Array(Buffer.from("der-crl"))
		const service = new TestLtv(
			{ nodeEnv: "test", tsaUrl: TSA_URL },
			{
				issuingCaCrl: async () => crl,
			}
		)

		expect(await service.revocationMaterial()).toEqual({ crls: [crl], note: null })
	})

	it("archives without a revocation answer when the CRL cannot be built", async () => {
		// A deployment holding no CA key answers 503 on the CRL endpoint. That must
		// cost the package its CRL, not its notarization.
		const service = new TestLtv(
			{ nodeEnv: "test", tsaUrl: TSA_URL },
			{
				issuingCaCrl: async () => {
					throw new Error("The certificate revocation list is not available.")
				},
			}
		)

		const revocation = await service.revocationMaterial()
		expect(revocation.crls).toEqual([])
		expect(revocation.note).toContain("CRL step failed")
		expect(revocation.note).toContain("Error")
		expect(revocation.note).not.toContain("not available")
	})

	it("redacts an allowlisted CRL failure and omits a foreign message", async () => {
		const service = new TestLtv(
			{ nodeEnv: "test", tsaUrl: TSA_URL },
			{
				issuingCaCrl: async () => {
					throw new CertificateError("MALFORMED", '{"password":"x y"} 639171234567')
				},
			}
		)

		const revocation = await service.revocationMaterial()
		expect(revocation.note).toContain("password=[redacted]")
		expect(revocation.note).toContain("[redacted phone]")
		expect(revocation.note).not.toContain("x y")
		expect(revocation.note).not.toContain("639171234567")
	})

	it("suppresses the incremental-update steps for an encrypted package", async () => {
		// A DSS written as plain objects into an encrypted PDF is a store no reader
		// can parse. The archiver says so rather than writing one.
		const service = new TestLtv({ nodeEnv: "test", tsaUrl: TSA_URL })
		const archiver = service.createArchiver({ encrypted: true })

		const pdf = new Uint8Array(Buffer.from("%PDF-1.7\n%%EOF\n"))
		const out = await archiver.archive(pdf, { certificatePems: [] })

		expect(Buffer.from(out)).toEqual(Buffer.from(pdf))
		expect(archiver.notes.join("\n")).toContain("Reached PAdES B-B.")
		expect(archiver.notes.join("\n")).toContain("encrypted")
	})

	it("passes the outage policy through to the archiver", async () => {
		// Same input to both. `refuse` throws. `proceed` keeps the bytes and
		// records why the level is lower.
		const notAPdf = new Uint8Array(Buffer.from("not a pdf"))

		const refusing = new TestLtv({
			nodeEnv: "test",
			tsaUrl: TSA_URL,
			tsaOutagePolicy: "refuse",
		}).createArchiver({})
		await expect(refusing.timestampSignature(notAPdf)).rejects.toBeInstanceOf(CertificateError)

		const proceeding = new TestLtv({
			nodeEnv: "test",
			tsaUrl: TSA_URL,
			tsaOutagePolicy: "proceed",
		}).createArchiver({})
		await expect(proceeding.timestampSignature(notAPdf)).resolves.toEqual(notAPdf)
		expect(proceeding.level).toBe("B-B")
		expect(proceeding.notes.join("\n")).toContain("Reached PAdES B-B.")
	})
})

describe("SIGNING_TSA_OUTAGE_POLICY", () => {
	it("accepts proceed and refuse, and rejects REFUSE and a blank value", () => {
		expect(signingTsaOutagePolicySchema.parse(undefined)).toBe("proceed")
		expect(signingTsaOutagePolicySchema.parse("proceed")).toBe("proceed")
		expect(signingTsaOutagePolicySchema.parse("refuse")).toBe("refuse")
		expect(signingTsaOutagePolicySchema.safeParse("REFUSE").success).toBe(false)
		expect(signingTsaOutagePolicySchema.safeParse("").success).toBe(false)
		expect(signingTsaOutagePolicySchema.safeParse("degrade").success).toBe(false)
	})
})

describe("PadesLtvService fallbacks", () => {
	it("matches the defaults the environment applies", () => {
		// Two places name these values, so the drift is pinned here rather than
		// discovered as a deployment that timed out after a different interval.
		// The schemas are checked directly: CI skips env validation, so `env` carries no defaults there.
		expect(signingTsaTimeoutMsSchema.parse(undefined)).toBe(TSA_FALLBACKS.timeoutMs)
		expect(signingTsaOutagePolicySchema.parse(undefined)).toBe(TSA_FALLBACKS.outagePolicy)
		// Guarded on the variables being unset and validation running (it is skipped under CI).
		if (
			process.env.CI ||
			process.env.SIGNING_TSA_TIMEOUT_MS ||
			process.env.SIGNING_TSA_OUTAGE_POLICY
		)
			return

		expect(env.SIGNING_TSA_TIMEOUT_MS).toBe(TSA_FALLBACKS.timeoutMs)
		expect(env.SIGNING_TSA_OUTAGE_POLICY).toBe(TSA_FALLBACKS.outagePolicy)
	})

	it("ships with no authority, so nothing timestamps until one is chosen", () => {
		if (process.env.SIGNING_TSA_URL) return

		expect(env.SIGNING_TSA_URL).toBeUndefined()
		expect(new PadesLtvService().configured()).toBe(false)
	})

	it("builds a real HTTP authority in production code paths", () => {
		// The seam the tests override must still resolve to the RFC 3161 client.
		const service = new PadesLtvService()
		const authority = (
			service as unknown as {
				authority: (url: string, timeoutMs: number) => TimestampAuthority
			}
		).authority(TSA_URL, 5_000)

		expect(authority).toBeInstanceOf(HttpTimestampAuthority)
	})
})
