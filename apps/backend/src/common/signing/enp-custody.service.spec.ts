/**
 * Managed ENP custody: issue on first use from the Quanby CA, store only
 * ciphertext, reuse the stored row, and reissue when revoked or near expiry.
 */

import "@/test-support/signing-spec-env"

import { randomBytes } from "node:crypto"
import { mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { getTableName } from "drizzle-orm"

import { initQuanbyCa, TrustAnchorStore } from "@repo/signing"

import { db } from "@/common/database/database.client"

import { EnpCustodyService } from "./enp-custody.service"
import type { SigningHostConfig } from "./signing-host.config"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
	},
}))

type Row = Record<string, unknown>

const state: {
	certificateRow: Row | null
	identity: Row | null
	inserts: Row[]
} = { certificateRow: null, identity: null, inserts: [] }

function mockDb() {
	;(db.select as jest.Mock).mockImplementation(() => {
		const chain = {
			table: null as unknown,
			from(table: unknown) {
				chain.table = table
				return chain
			},
			leftJoin: () => chain,
			where: () => chain,
			limit: () => {
				const name = getTableName(chain.table as Parameters<typeof getTableName>[0])
				if (name === "enp_signing_certificates") {
					return state.certificateRow ? [state.certificateRow] : []
				}
				return state.identity ? [state.identity] : []
			},
		}
		return chain
	})
	;(db.insert as jest.Mock).mockImplementation(() => {
		const chain = {
			stored: null as Row | null,
			values(values: Row) {
				chain.stored = values
				return chain
			},
			onConflictDoUpdate: () => chain,
			returning: () => {
				const row = { id: "cert-1", createdAt: new Date(), ...chain.stored }
				state.certificateRow = row
				state.inserts.push(row)
				return [row]
			},
		}
		return chain
	})
}

const caRoot = mkdtempSync(join(tmpdir(), "qsign-custody-spec-"))
const PASSPHRASE = "spec-ca-pass"
let host: SigningHostConfig

class TestCustody extends EnpCustodyService {
	constructor(
		anchors?: TrustAnchorStore,
		private readonly overrides: SigningHostConfig = host
	) {
		super(anchors)
	}
	protected override hostConfig(): SigningHostConfig {
		return this.overrides
	}
}

beforeAll(() => {
	const keyDir = join(caRoot, "keys")
	const caDir = join(caRoot, "ca")
	initQuanbyCa({
		keyDir,
		outDir: caDir,
		passphrase: PASSPHRASE,
		crlUrl: "http://127.0.0.1/crl/custody-spec.crl",
	})
	host = {
		nodeEnv: "test",
		caIssuingCertPem: readFileSync(join(caDir, "issuing.pem"), "utf8"),
		caRootCertPem: readFileSync(join(caDir, "root.pem"), "utf8"),
		caIssuingKeyPem: readFileSync(join(keyDir, "issuing.key.pem"), "utf8"),
		caKeyPassphrase: PASSPHRASE,
		enpCustodyKek: randomBytes(32).toString("base64"),
	}
})

beforeEach(() => {
	state.certificateRow = null
	state.identity = {
		name: "Atty. Elena Reyes",
		email: "lawyer@qlegal.local",
		sealDisplayName: null,
		rollNo: "12345",
	}
	state.inserts = []
	jest.clearAllMocks()
	mockDb()
})

function anchors(): TrustAnchorStore {
	return TrustAnchorStore.fromPem([host.caRootCertPem ?? "", host.caIssuingCertPem ?? ""])
}

describe("EnpCustodyService", () => {
	it("returns null when custody is not configured", async () => {
		const service = new TestCustody(anchors(), { nodeEnv: "test" })
		expect(service.isConfigured()).toBe(false)
		expect(await service.heldKeystoreFor("enp-1")).toBeNull()
	})

	it("issues on first use and the custodied key signs", async () => {
		const service = new TestCustody(anchors())
		const held = await service.heldKeystoreFor("enp-1")
		expect(held).not.toBeNull()
		expect(state.inserts).toHaveLength(1)
		expect(held?.certificate.subjectCommonName).toBe("Atty. Elena Reyes")
		const signature = await held?.signingKey.sign(new Uint8Array(32))
		expect(signature?.byteLength).toBeGreaterThan(0)
		// Only ciphertext is stored.
		expect(String(state.certificateRow?.encryptedPrivateKey)).not.toContain("PRIVATE KEY")
	}, 30_000)

	it("reuses the stored certificate and reissues after revocation", async () => {
		const service = new TestCustody(anchors())
		await service.heldKeystoreFor("enp-1")
		expect(state.inserts).toHaveLength(1)

		const again = await service.heldKeystoreFor("enp-1")
		expect(again).not.toBeNull()
		expect(state.inserts).toHaveLength(1)

		state.certificateRow = { ...(state.certificateRow as Row), revokedAt: new Date() }
		state.identity = {
			...(state.identity as Row),
			rollNo: "R-777",
			sealDisplayName: "Atty. Elena Reyes",
		}
		const reissued = await service.heldKeystoreFor("enp-1")
		expect(state.inserts).toHaveLength(2)
		expect(reissued?.certificate.subjectCommonName).toBe("Atty. Elena Reyes")
		expect(reissued?.certificate.subjectDistinguishedName).toContain("R-777")
		expect(reissued?.certificate.subjectDistinguishedName).not.toContain("enp-1")
		expect(String(state.inserts[1]?.subject)).toContain("serialNumber=R-777")
		expect(String(state.inserts[1]?.subject)).toContain("emailAddress=lawyer@qlegal.local")
		const serial = String(reissued?.certificate.serialNumber ?? "")
		expect(serial).toMatch(/^[0-9A-F]{32}$/)
		const first = Number.parseInt(serial.slice(0, 2), 16)
		expect(first).toBeGreaterThanOrEqual(0x01)
		expect(first).toBeLessThanOrEqual(0x7f)
	}, 60_000)

	it("refuses a stored key the custody KEK cannot open, before a signature", async () => {
		const service = new TestCustody(anchors())
		await service.heldKeystoreFor("enp-1")
		const stored = String(state.certificateRow?.encryptedPrivateKey)
		state.certificateRow = {
			...(state.certificateRow as Row),
			encryptedPrivateKey: `${stored.slice(0, -8)}AAAAAAAA`,
		}

		await expect(service.heldKeystoreFor("enp-1")).rejects.toMatchObject({
			code: "UNPROCESSABLE_CONTENT",
			data: { code: "ENP_CUSTODY_KEY" },
		})
		await expect(service.heldKeystoreFor("enp-1")).rejects.not.toThrow(/SIGNING_SEAL_KEK/)
	}, 30_000)
})
