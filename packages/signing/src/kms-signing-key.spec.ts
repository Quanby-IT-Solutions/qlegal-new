import { createHash } from "node:crypto"
import forge from "node-forge"
import { describe, expect, it } from "vitest"

import { KMS_SIGN_ALGORITHM, kmsSigningKey, type KmsClient } from "./kms-signing-key.js"

describe("KmsSigningKey", () => {
	it("forwards the digest to the fake client and does not request the public key", async () => {
		const calls: Array<{ keyRef: string; alg: string; digestLength: number }> = []
		const signature = new Uint8Array([9, 8, 7])
		const client: KmsClient = {
			async sign(keyRef, digest, alg) {
				calls.push({ keyRef, alg, digestLength: digest.byteLength })
				return signature
			},
			async getPublicKey() {
				throw new Error("the signing key must not fetch a public key to sign")
			},
		}

		const key = kmsSigningKey({
			client,
			keyRef: "seal/test",
			certificatePem: parseableCertificatePem(),
			chainPem: ["-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----"],
		})
		const digest = createHash("sha256").update("kms").digest()
		await expect(key.sign(new Uint8Array(digest))).resolves.toEqual(signature)
		expect(calls).toEqual([{ keyRef: "seal/test", alg: KMS_SIGN_ALGORITHM, digestLength: 32 }])
		expect(key.chainPem).toHaveLength(1)
	})
})

function parseableCertificatePem(): string {
	const keys = forge.pki.rsa.generateKeyPair(2048)
	const certificate = forge.pki.createCertificate()
	certificate.publicKey = keys.publicKey
	certificate.serialNumber = "01"
	certificate.validity.notBefore = new Date("2026-01-01T00:00:00.000Z")
	certificate.validity.notAfter = new Date("2036-01-01T00:00:00.000Z")
	const subject = [{ shortName: "CN", value: "KMS test" }]
	certificate.setSubject(subject)
	certificate.setIssuer(subject)
	certificate.sign(keys.privateKey, forge.md.sha256.create())
	return forge.pki.certificateToPem(certificate)
}
