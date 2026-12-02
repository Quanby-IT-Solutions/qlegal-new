/**
 * Managed-custody issuance: an ENP leaf minted entirely in memory from PEM CA
 * material, wrapped with wrapPkcs8, and able to sign through
 * encryptedSigningKey without the plaintext key ever being stored.
 */

import { randomBytes } from "node:crypto"
import { mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import forge from "node-forge"
import { beforeAll, describe, expect, it } from "vitest"

import {
	assertEncryptedKeyMatchesCertificate,
	EncryptedSealSource,
	wrapPkcs8,
} from "./encrypted-signing-key.js"
import { initQuanbyCa, issueEnpSigningKeyMaterial } from "./quanby-ca.js"
import { assertUsableForSigning, TrustAnchorStore } from "./trust-anchors.js"

const PASSPHRASE = "throwaway-ca-pass"
const CRL = "http://127.0.0.1/crl/quanby-custody-test.crl"

const root = mkdtempSync(join(tmpdir(), "qsign-enp-custody-"))
const keyDir = join(root, "keys")
const caDir = join(root, "ca")
const now = new Date("2026-06-01T00:00:00.000Z")
const validUntil = new Date("2028-06-01T00:00:00.000Z")

let issuingCertPem = ""
let rootCertPem = ""
let encryptedIssuingKeyPem = ""

beforeAll(() => {
	initQuanbyCa({ keyDir, outDir: caDir, passphrase: PASSPHRASE, crlUrl: CRL, now })
	issuingCertPem = readFileSync(join(caDir, "issuing.pem"), "utf8")
	rootCertPem = readFileSync(join(caDir, "root.pem"), "utf8")
	encryptedIssuingKeyPem = readFileSync(join(keyDir, "issuing.key.pem"), "utf8")
})

function issue() {
	return issueEnpSigningKeyMaterial({
		issuingCertPem,
		rootCertPem,
		encryptedIssuingKeyPem,
		keyPassphrase: PASSPHRASE,
		name: "Ada Notary",
		rollNumber: "29395",
		email: "ada@test.local",
		validUntil,
		now,
	})
}

describe("issueEnpSigningKeyMaterial", () => {
	it("mints a leaf that chains to the CA with the ENP subject", () => {
		const material = issue()
		const leaf = forge.pki.certificateFromPem(material.certificatePem)
		expect(material.subject).toContain("commonName=Ada Notary")
		expect(material.subject).toContain("serialNumber=29395")
		// Same rule as the uploaded-.p12 path: custody must not stamp the
		// operator's organization onto a notary who does not belong to it.
		expect(material.subject).not.toContain("organizationName")
		expect(leaf.validity.notAfter.getTime()).toBe(validUntil.getTime())
		expect(material.chainPem).toHaveLength(2)

		const anchors = TrustAnchorStore.fromPem([rootCertPem, issuingCertPem])
		expect(anchors.verifyChain(material.certificatePem, material.chainPem)).toBe(true)
	})

	it("yields a key that signs through encrypted custody and passes the signing gate", async () => {
		const material = issue()
		const kek = new Uint8Array(randomBytes(32))
		const encryptedPrivateKey = wrapPkcs8(material.privateKeyPem, kek)
		const custody = {
			certificatePem: material.certificatePem,
			chainPem: material.chainPem,
			encryptedPrivateKey,
			kek,
		}
		await assertEncryptedKeyMatchesCertificate(custody)

		const source = new EncryptedSealSource(custody)
		const keystore = await source.load()
		expect(keystore.privateKeyPem).toBe("")
		const anchors = TrustAnchorStore.fromPem([rootCertPem, issuingCertPem])
		const verdict = assertUsableForSigning(keystore, {
			anchors,
			now,
			requireTrustedChain: true,
		})
		expect(verdict.chainTrusted).toBe(true)
	})

	it("refuses a wrong CA key passphrase and a stale valid-until", () => {
		expect(() =>
			issueEnpSigningKeyMaterial({
				issuingCertPem,
				rootCertPem,
				encryptedIssuingKeyPem,
				keyPassphrase: "wrong",
				name: "Ada Notary",
				rollNumber: "29395",
				email: "ada@test.local",
				validUntil,
				now,
			})
		).toThrow("The issuing CA key could not be decrypted")
		expect(() =>
			issueEnpSigningKeyMaterial({
				issuingCertPem,
				rootCertPem,
				encryptedIssuingKeyPem,
				keyPassphrase: PASSPHRASE,
				name: "Ada Notary",
				rollNumber: "29395",
				email: "ada@test.local",
				validUntil: new Date(now.getTime() - 1),
				now,
			})
		).toThrow("valid-until")
	})
})
