import { createHash, randomBytes } from "node:crypto"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import forge from "node-forge"
import { beforeAll, describe, expect, it } from "vitest"

import {
	assertEncryptedKeyMatchesCertificate,
	encryptedSigningKey,
	sealKekFromBase64,
	wrapPkcs8,
} from "./encrypted-signing-key.js"
import { initQuanbyCa, issueSealCertificate, SEAL_COMMON_NAME } from "./quanby-ca.js"
import { TrustAnchorStore } from "./trust-anchors.js"

const PASSPHRASE = "throwaway-ca-pass"
const root = mkdtempSync(join(tmpdir(), "qsign-seal-key-"))
const keyDir = join(root, "keys")
const caDir = join(root, "ca")
const now = new Date("2026-06-01T00:00:00.000Z")
const validUntil = new Date("2031-06-01T00:00:00.000Z")
const kek = randomBytes(32)

let certificatePem = ""
let chainPem: string[] = []
let wrapped = ""

beforeAll(() => {
	initQuanbyCa({
		keyDir,
		outDir: caDir,
		passphrase: PASSPHRASE,
		crlUrl: "http://127.0.0.1/crl/seal.crl",
		now,
	})
	const issued = issueSealCertificate({
		caDir,
		keyDir,
		keyPassphrase: PASSPHRASE,
		validUntil,
		now,
	})
	certificatePem = issued.certificatePem
	chainPem = issued.chainPem
	wrapped = wrapPkcs8(issued.privateKeyPem, kek)
	expect(issued.subject).toContain(SEAL_COMMON_NAME)
	expect(issued.subject).not.toContain("serialNumber=")
	expect(issued.privateKeyPem).toContain("BEGIN PRIVATE KEY")
	expect(wrapped).not.toContain("BEGIN")
})

describe("issueSealCertificate", () => {
	it("chains to the throwaway issuing CA and is not an ENP", () => {
		const store = TrustAnchorStore.fromPem([
			// chain is issuing then root; both are anchors when loaded from the files
			...chainPem,
		])
		expect(store.verifyChain(certificatePem, chainPem)).toBe(true)
		const certificate = forge.pki.certificateFromPem(certificatePem)
		expect(certificate.subject.getField("O")?.value).toBe("Quanby Solutions, Inc.")
		expect(certificate.subject.getField("CN")?.value).toBe(SEAL_COMMON_NAME)
		expect(certificate.subject.getField("serialNumber")).toBeNull()
		expect(certificate.getExtension("subjectAltName")).toBeNull()
	})
})

describe("EncryptedSigningKey", () => {
	it("signs twice from ciphertext and matches the certificate", async () => {
		const material = { certificatePem, chainPem, encryptedPrivateKey: wrapped, kek }
		await assertEncryptedKeyMatchesCertificate(material)
		const key = encryptedSigningKey(material)
		const digest = createHash("sha256").update("second").digest()
		const signature = await key.sign(new Uint8Array(digest))
		const certificate = forge.pki.certificateFromPem(certificatePem)
		expect(
			(certificate.publicKey as forge.pki.rsa.PublicKey).verify(
				digest.toString("binary"),
				Buffer.from(signature).toString("binary"),
				"RSASSA-PKCS1-V1_5"
			)
		).toBe(true)
		expect(wrapped).not.toContain("PRIVATE KEY")
	})

	it("refuses a KEK that is not 32 bytes and a KEK that does not open the key", async () => {
		expect(() => sealKekFromBase64(Buffer.from("short").toString("base64"))).toThrow(/32 bytes/)
		await expect(
			assertEncryptedKeyMatchesCertificate({
				certificatePem,
				chainPem,
				encryptedPrivateKey: wrapped,
				kek: randomBytes(32),
			})
		).rejects.toThrow(/SIGNING_SEAL_KEK/)
	})

	it("names the custody KEK when that key will not open, and not the seal KEK", async () => {
		await expect(
			assertEncryptedKeyMatchesCertificate({
				certificatePem,
				chainPem,
				encryptedPrivateKey: wrapped,
				kek: randomBytes(32),
				subject: "enp-custody",
			})
		).rejects.toThrow(/SIGNING_ENP_CUSTODY_KEK/)
		await expect(
			assertEncryptedKeyMatchesCertificate({
				certificatePem,
				chainPem,
				encryptedPrivateKey: wrapped,
				kek: randomBytes(32),
				subject: "enp-custody",
			})
		).rejects.not.toThrow(/SIGNING_SEAL_KEK/)
	})
})
