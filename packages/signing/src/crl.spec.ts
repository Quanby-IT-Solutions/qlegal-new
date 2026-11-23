/**
 * The Quanby Signing CA's CRL, built by the same issuing-CA material the
 * platform uses for ENP custody. Throwaway CA from `initQuanbyCa` in a temp
 * directory: no real key, no network.
 */

import { createVerify, X509Certificate } from "node:crypto"
import { mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import forge from "node-forge"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { buildCrl } from "./crl.js"
import { initQuanbyCa } from "./quanby-ca.js"
import { parseCrl } from "./revocation.js"

const PASSPHRASE = "throwaway-crl-pass"
const now = new Date("2026-11-15T04:00:00.000Z")

let issuingPem = ""
let issuingKeyPem = ""
let rootPem = ""

beforeAll(() => {
	const dir = mkdtempSync(join(tmpdir(), "qsign-crl-"))
	initQuanbyCa({
		keyDir: join(dir, "keys"),
		outDir: join(dir, "ca"),
		passphrase: PASSPHRASE,
		crlUrl: "http://127.0.0.1/crl/quanby-test.crl",
		now,
	})
	issuingPem = readFileSync(join(dir, "ca", "issuing.pem"), "utf8")
	rootPem = readFileSync(join(dir, "ca", "root.pem"), "utf8")
	issuingKeyPem = readFileSync(join(dir, "keys", "issuing.key.pem"), "utf8")
}, 120_000)

function parts(der: Uint8Array) {
	const crl = forge.asn1.fromDer(forge.util.createBuffer(Buffer.from(der).toString("binary")))
	const [tbs, algorithm, signature] = crl.value as forge.asn1.Asn1[]
	return { tbs: tbs!, algorithm: algorithm!, signature: signature! }
}

describe("buildCrl", () => {
	it("is a DER CRL issued by the CA whose signature verifies against the CA certificate", () => {
		const built = buildCrl({
			issuingCertPem: issuingPem,
			encryptedIssuingKeyPem: issuingKeyPem,
			keyPassphrase: PASSPHRASE,
			revoked: [],
			now,
		})
		const { tbs, algorithm, signature } = parts(built.der)
		const fields = tbs.value as forge.asn1.Asn1[]

		// v2, sha256WithRSAEncryption
		expect(forge.util.bytesToHex(fields[0]!.value as string)).toBe("01")
		const algorithmOid = forge.asn1.derToOid(
			((algorithm.value as forge.asn1.Asn1[])[0] as forge.asn1.Asn1).value as string
		)
		expect(algorithmOid).toBe("1.2.840.113549.1.1.11")

		// Issuer is byte-for-byte the CA certificate's subject.
		const issuingTbs = (
			forge.pki.certificateToAsn1(forge.pki.certificateFromPem(issuingPem))
				.value as forge.asn1.Asn1[]
		)[0]!
		const certSubject = forge.asn1.toDer((issuingTbs.value as forge.asn1.Asn1[])[5]!).getBytes()
		expect(forge.asn1.toDer(fields[2]!).getBytes()).toBe(certSubject)
		expect(new X509Certificate(issuingPem).subject).toContain("CN=Quanby Signing CA")

		// Signature checked by Node's crypto, not by the code that made it.
		const tbsDer = Buffer.from(forge.asn1.toDer(tbs).getBytes(), "binary")
		const sig = Buffer.from((signature.value as string).slice(1), "binary")
		const verifies = (data: Buffer) =>
			createVerify("sha256").update(data).verify(new X509Certificate(issuingPem).publicKey, sig)
		expect(verifies(tbsDer)).toBe(true)
		const tampered = Buffer.from(tbsDer)
		tampered.writeUInt8(tampered.readUInt8(tampered.length - 1) ^ 0xff, tampered.length - 1)
		expect(verifies(tampered)).toBe(false)

		// A different CA's key does not verify it.
		expect(
			createVerify("sha256").update(tbsDer).verify(new X509Certificate(rootPem).publicKey, sig)
		).toBe(false)
	})

	it("lists revoked serials, leaves others good, and carries the update window", () => {
		const revokedAt = new Date("2026-11-14T10:00:00.000Z")
		const built = buildCrl({
			issuingCertPem: issuingPem,
			encryptedIssuingKeyPem: issuingKeyPem,
			keyPassphrase: PASSPHRASE,
			revoked: [{ serialNumber: "00AABBCCDDEEFF00112233445566778899", revokedAt }],
			now,
		})

		const revoked = parseCrl(built.der, "00aabbccddeeff00112233445566778899")
		expect(revoked.status).toBe("REVOKED")
		expect(revoked.revokedAt?.toISOString()).toBe(revokedAt.toISOString())
		expect(parseCrl(built.der, "00112233445566778899aabbccddeeff00").status).toBe("GOOD")

		expect(built.thisUpdate.getTime()).toBe(now.getTime() - 60_000)
		expect(built.nextUpdate.getTime()).toBe(now.getTime() + 24 * 60 * 60 * 1000)
		expect(revoked.nextUpdate?.toISOString()).toBe(built.nextUpdate.toISOString())
	})

	it("names the issuing CA key and a CRL number that only rises", () => {
		const first = buildCrl({
			issuingCertPem: issuingPem,
			encryptedIssuingKeyPem: issuingKeyPem,
			keyPassphrase: PASSPHRASE,
			revoked: [],
			now,
		})
		const second = buildCrl({
			issuingCertPem: issuingPem,
			encryptedIssuingKeyPem: issuingKeyPem,
			keyPassphrase: PASSPHRASE,
			revoked: [],
			now: new Date(now.getTime() + 5 * 60_000),
		})
		expect(second.crlNumber).toBeGreaterThan(first.crlNumber)

		const issuingCert = forge.pki.certificateFromPem(issuingPem)
		const ski = (
			issuingCert.getExtension("subjectKeyIdentifier") as { subjectKeyIdentifier: string }
		).subjectKeyIdentifier
		const hex = forge.util.bytesToHex(forge.asn1.toDer(parts(first.der).tbs).getBytes())
		expect(hex).toContain(ski.toLowerCase())
	})

	it("refuses a wrong passphrase and a missing passphrase", () => {
		expect(() =>
			buildCrl({
				issuingCertPem: issuingPem,
				encryptedIssuingKeyPem: issuingKeyPem,
				keyPassphrase: "not-the-passphrase",
				revoked: [],
				now,
			})
		).toThrow("could not be decrypted")
		expect(() =>
			buildCrl({
				issuingCertPem: issuingPem,
				encryptedIssuingKeyPem: issuingKeyPem,
				keyPassphrase: "",
				revoked: [],
				now,
			})
		).toThrow("passphrase is required")
	})

	it("wraps a forge Unparsed DER decrypt failure as could not be decrypted", () => {
		const decrypt = vi.spyOn(forge.pki, "decryptRsaPrivateKey").mockImplementation(() => {
			throw new Error("Unparsed DER bytes remain after ASN.1 parsing.")
		})
		try {
			let caught: unknown
			try {
				buildCrl({
					issuingCertPem: issuingPem,
					encryptedIssuingKeyPem: issuingKeyPem,
					keyPassphrase: "not-the-passphrase",
					revoked: [],
					now,
				})
			} catch (error) {
				caught = error
			}
			expect(caught).toBeInstanceOf(Error)
			const failure = caught as Error & { cause?: unknown }
			expect(failure.message).toBe("The issuing CA key could not be decrypted")
			expect(failure.message).not.toContain("Unparsed DER")
			expect(failure.cause).toBeUndefined()
			expect(decrypt).toHaveBeenCalled()
		} finally {
			decrypt.mockRestore()
		}
	})

	it("refuses a wrong passphrase for 50 fresh salts", () => {
		const key = forge.pki.decryptRsaPrivateKey(issuingKeyPem, PASSPHRASE)
		expect(key).toBeTruthy()
		for (let attempt = 0; attempt < 50; attempt++) {
			const encrypted = forge.pki.encryptRsaPrivateKey(key!, PASSPHRASE)
			let caught: unknown
			try {
				buildCrl({
					issuingCertPem: issuingPem,
					encryptedIssuingKeyPem: encrypted,
					keyPassphrase: "not-the-passphrase",
					revoked: [],
					now,
				})
			} catch (error) {
				caught = error
			}
			expect(caught).toBeInstanceOf(Error)
			const failure = caught as Error & { cause?: unknown }
			expect(failure.message).toBe("The issuing CA key could not be decrypted")
			expect(failure.message).not.toContain("not-the-passphrase")
			expect(failure.message).not.toContain("Unparsed DER")
			expect(failure.cause).toBeUndefined()
		}
	})
})
