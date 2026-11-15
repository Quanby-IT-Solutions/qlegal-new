/**
 * QUA-662: the CRL distribution point in the Quanby Signing CA certificates
 * must answer, anonymously, with a DER CRL the issuing CA signed.
 *
 * Real HTTP through Nest with the same global guards `AppModule` registers.
 * The CA is a throwaway made in a temp directory by `initQuanbyCa`.
 */

import "@/test-support/signing-spec-env"

import { Controller, Get, SetMetadata, VersioningType, type INestApplication } from "@nestjs/common"
import { APP_FILTER, APP_GUARD } from "@nestjs/core"
import { Test } from "@nestjs/testing"
import { createVerify, X509Certificate } from "node:crypto"
import { mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import forge from "node-forge"
import request from "supertest"
import type { App } from "supertest/types"

import { initQuanbyCa, parseCrl } from "@repo/signing"

import { db } from "@/common/database/database.client"
import type { SigningHostConfig } from "@/common/signing/signing-host.config"

import { CRL_CACHE_TTL_MS, PkiCrlService } from "./pki-crl.service"
import { PkiController } from "./pki.controller"

// Same metadata key and value `@AllowAnonymous()` writes; the guards read "PUBLIC".
jest.mock("@thallesp/nestjs-better-auth", () => ({
	AllowAnonymous: () => SetMetadata("PUBLIC", true),
}))

jest.mock("@repo/auth/mfa-requirement", () => ({
	isEmailMfaRequiredForUser: jest.fn(async () => false),
	invalidateEmailMfaPreferenceCache: jest.fn(),
}))

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), insert: jest.fn() },
}))

jest.setTimeout(120_000)

const PASSPHRASE = "spec-crl-pass"
const CRL_PATH = "/api/v1/pki/crl/quanby-signing-ca.crl"

let host: SigningHostConfig
let issuingPem = ""
let revokedRows: Array<{ serialNumber: string; revokedAt: Date }> = []
let clock = new Date("2026-11-15T04:00:00.000Z")

class TestPkiCrlService extends PkiCrlService {
	constructor(private readonly config: () => SigningHostConfig) {
		super()
	}
	protected override hostConfig(): SigningHostConfig {
		return this.config()
	}
	protected override now(): Date {
		return clock
	}
}

/** Behind the same global guards; an authenticated route, to prove they bite. */
@Controller({ path: "probe-private", version: "1" })
class PrivateProbeController {
	@Get()
	read() {
		return { secret: true }
	}
}

function binaryBody(res: request.Response, done: (error: Error | null, body: Buffer) => void) {
	const chunks: Buffer[] = []
	res.on("data", (chunk: Buffer) => chunks.push(chunk))
	res.on("end", () => done(null, Buffer.concat(chunks)))
}

describe("GET /api/v1/pki/crl/quanby-signing-ca.crl", () => {
	let app: INestApplication<App>
	let service: TestPkiCrlService
	let activeHost: () => SigningHostConfig

	beforeAll(async () => {
		const dir = mkdtempSync(join(tmpdir(), "qsign-pki-spec-"))
		initQuanbyCa({
			keyDir: join(dir, "keys"),
			outDir: join(dir, "ca"),
			passphrase: PASSPHRASE,
			crlUrl: "http://127.0.0.1/crl/quanby-signing-ca.crl",
		})
		issuingPem = readFileSync(join(dir, "ca", "issuing.pem"), "utf8")
		host = {
			nodeEnv: "test",
			caIssuingCertPem: issuingPem,
			caRootCertPem: readFileSync(join(dir, "ca", "root.pem"), "utf8"),
			caIssuingKeyPem: readFileSync(join(dir, "keys", "issuing.key.pem"), "utf8"),
			caKeyPassphrase: PASSPHRASE,
		}
	})

	beforeEach(async () => {
		jest.clearAllMocks()
		revokedRows = []
		clock = new Date("2026-11-15T04:00:00.000Z")
		activeHost = () => host
		;(db.select as jest.Mock).mockImplementation(() => ({
			from: () => ({ where: async () => revokedRows }),
		}))
		service = new TestPkiCrlService(() => activeHost())

		const { MaintenanceGuard } = await import("@/shared/guards/maintenance.guard")
		const { EmailVerifiedGuard } = await import("@/shared/guards/email-verified.guard")
		const { PlatformEntryGuard } = await import("@/shared/guards/platform-entry.guard")
		const { QlegalSessionGuard } = await import("@/shared/guards/qlegal-session.guard")
		const { HttpExceptionFilter } = await import("@/common/filters/http-exception.filter")

		const moduleRef = await Test.createTestingModule({
			controllers: [PkiController, PrivateProbeController],
			providers: [
				{ provide: PkiCrlService, useValue: service },
				{ provide: APP_GUARD, useClass: MaintenanceGuard },
				{ provide: APP_GUARD, useClass: EmailVerifiedGuard },
				{ provide: APP_GUARD, useClass: PlatformEntryGuard },
				{ provide: APP_GUARD, useClass: QlegalSessionGuard },
				{ provide: APP_FILTER, useClass: HttpExceptionFilter },
			],
		}).compile()
		app = moduleRef.createNestApplication<INestApplication<App>>({ logger: false })
		app.setGlobalPrefix("api")
		app.enableVersioning({ type: VersioningType.URI })
		await app.init()
	})

	afterEach(async () => {
		delete process.env.MAINTENANCE_MODE
		await app?.close()
	})

	async function fetchCrl(): Promise<{ response: request.Response; der: Buffer }> {
		const response = await request(app.getHttpServer())
			.get(CRL_PATH)
			.buffer(true)
			.parse(binaryBody as Parameters<request.Test["parse"]>[0])
		return { response, der: response.body as Buffer }
	}

	function parseCrlDer(der: Buffer) {
		const crl = forge.asn1.fromDer(forge.util.createBuffer(der.toString("binary")))
		const [tbs, , signature] = crl.value as forge.asn1.Asn1[]
		return { tbs: tbs!, signature: signature! }
	}

	it("sanity: the global guards turn an anonymous caller away from a private route", async () => {
		await request(app.getHttpServer()).get("/api/v1/probe-private").expect(401)
	})

	it("serves a DER CRL anonymously as application/pkix-crl, issued and signed by the CA", async () => {
		const { response, der } = await fetchCrl()

		expect(response.status).toBe(200)
		expect(response.headers["content-type"]).toBe("application/pkix-crl")
		expect(response.headers["cache-control"]).toContain("public")
		expect(response.headers["set-cookie"]).toBeUndefined()
		expect(Number(response.headers["content-length"])).toBe(der.byteLength)

		const { tbs, signature } = parseCrlDer(der)
		const fields = tbs.value as forge.asn1.Asn1[]

		// Issuer is the CA certificate's subject, byte for byte.
		const issuingTbs = (
			forge.pki.certificateToAsn1(forge.pki.certificateFromPem(issuingPem))
				.value as forge.asn1.Asn1[]
		)[0]!
		const certSubject = forge.asn1.toDer((issuingTbs.value as forge.asn1.Asn1[])[5]!).getBytes()
		expect(forge.asn1.toDer(fields[2]!).getBytes()).toBe(certSubject)

		// The signature verifies against the CA certificate (Node crypto, not forge).
		const tbsDer = Buffer.from(forge.asn1.toDer(tbs).getBytes(), "binary")
		const sig = Buffer.from((signature.value as string).slice(1), "binary")
		const ca = new X509Certificate(issuingPem)
		expect(createVerify("sha256").update(tbsDer).verify(ca.publicKey, sig)).toBe(true)
	})

	it("stays reachable while maintenance mode is on", async () => {
		process.env.MAINTENANCE_MODE = "true"

		const { response } = await fetchCrl()

		expect(response.status).toBe(200)
		expect(response.headers["content-type"]).toBe("application/pkix-crl")
	})

	it("lists a revoked ENP certificate and keeps the rest good", async () => {
		const revokedAt = new Date("2026-11-14T09:00:00.000Z")
		revokedRows = [{ serialNumber: "00AABBCCDDEEFF00112233445566778899", revokedAt }]

		const { der } = await fetchCrl()

		const revoked = parseCrl(der, "00AABBCCDDEEFF00112233445566778899")
		expect(revoked.status).toBe("REVOKED")
		expect(revoked.revokedAt?.toISOString()).toBe(revokedAt.toISOString())
		expect(parseCrl(der, "00112233445566778899AABBCCDDEEFF00").status).toBe("GOOD")
	})

	it("reuses the signed list inside the cache window and rebuilds after it", async () => {
		await fetchCrl()
		await fetchCrl()
		expect(db.select).toHaveBeenCalledTimes(1)

		clock = new Date(clock.getTime() + CRL_CACHE_TTL_MS + 1000)
		await fetchCrl()
		expect(db.select).toHaveBeenCalledTimes(2)
	})

	it("answers 503, not an HTML page or an unsigned list, when the deployment holds no CA key", async () => {
		activeHost = () => ({ nodeEnv: "test" })

		const response = await request(app.getHttpServer()).get(CRL_PATH)

		expect(response.status).toBe(503)
		expect(response.headers["content-type"]).toContain("application/json")
		expect(db.select).not.toHaveBeenCalled()
	})

	it("answers 404 for a CA name it does not issue", async () => {
		await request(app.getHttpServer()).get("/api/v1/pki/crl/other-ca.crl").expect(404)
	})
})
