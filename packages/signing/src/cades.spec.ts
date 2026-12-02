import forge from "node-forge"
import { beforeAll, describe, expect, it } from "vitest"

import { assertLooksLikeCades, signCades, verifyCades } from "./cades.js"
import { TrustAnchorStore } from "./trust-anchors.js"
import { CertificateError } from "./types.js"

const PASSWORD = "cades-fixture"

/** A keystore and its CA, generated in-test — never a real one. */
function buildKeystore(label: string) {
	const now = Date.now()
	const caKeys = forge.pki.rsa.generateKeyPair(2048)
	const ca = forge.pki.createCertificate()
	ca.publicKey = caKeys.publicKey
	ca.serialNumber = "01"
	ca.validity.notBefore = new Date(now - 86_400_000)
	ca.validity.notAfter = new Date(now + 10 * 86_400_000)
	const caName = [
		{ shortName: "CN", value: `${label} CA` },
		{ shortName: "C", value: "PH" },
	]
	ca.setSubject(caName)
	ca.setIssuer(caName)
	ca.setExtensions([{ name: "basicConstraints", cA: true }])
	ca.sign(caKeys.privateKey, forge.md.sha256.create())

	const leafKeys = forge.pki.rsa.generateKeyPair(2048)
	const leaf = forge.pki.createCertificate()
	leaf.publicKey = leafKeys.publicKey
	leaf.serialNumber = "0a01"
	leaf.validity.notBefore = new Date(now - 3_600_000)
	leaf.validity.notAfter = new Date(now + 365 * 86_400_000)
	leaf.setSubject([
		{ shortName: "CN", value: `${label} Seal` },
		{ shortName: "C", value: "PH" },
	])
	leaf.setIssuer(caName)
	leaf.setExtensions([
		{ name: "basicConstraints", cA: false },
		{ name: "keyUsage", critical: true, digitalSignature: true },
	])
	leaf.sign(caKeys.privateKey, forge.md.sha256.create())

	const der = forge.asn1
		.toDer(forge.pkcs12.toPkcs12Asn1(leafKeys.privateKey, [leaf], PASSWORD, { algorithm: "3des" }))
		.getBytes()

	return {
		p12: new Uint8Array(Buffer.from(der, "binary")),
		caPem: forge.pki.certificateToPem(ca),
	}
}

describe("detached CAdES signatures", async () => {
	let seal: ReturnType<typeof buildKeystore>
	let other: ReturnType<typeof buildKeystore>

	beforeAll(() => {
		seal = buildKeystore("Platform")
		other = buildKeystore("Unrelated")
	}, 60_000)

	const csv = () => new Uint8Array(Buffer.from("id,name\n1,Jan Orlan\n2,Maria Clara\n"))

	it("signs arbitrary bytes and reports the signing certificate", async () => {
		const { signature, certificate } = await signCades({
			data: csv(),
			p12: seal.p12,
			passphrase: PASSWORD,
		})

		// A DER SEQUENCE, i.e. a real PKCS#7 structure.
		expect(signature[0]).toBe(0x30)
		expect(signature.byteLength).toBeGreaterThan(500)
		expect(certificate.subjectCommonName).toBe("Platform Seal")
	})

	it("is detached: the signature does not carry the content", async () => {
		const data = csv()
		const { signature } = await signCades({ data, p12: seal.p12, passphrase: PASSWORD })

		// The point of detached: the artefact a user downloads is byte-identical
		// to the signed one, and the proof travels beside it rather than
		// wrapping it. A signature containing the content would also leak the
		// data to anyone holding only the .p7s.
		expect(Buffer.from(signature).includes(Buffer.from("Maria Clara"))).toBe(false)
	})

	it("verifies against the exact bytes it signed", async () => {
		const data = csv()
		const { signature } = await signCades({ data, p12: seal.p12, passphrase: PASSWORD })

		const verdict = verifyCades({ data, signature })

		expect(verdict.signatureIntact).toBe(true)
		expect(verdict.failureReason).toBeNull()
		expect(verdict.certificate?.subjectCommonName).toBe("Platform Seal")
		expect(verdict.signingTime).toBeInstanceOf(Date)
	})

	it("rejects the signature when a single byte of the file changes", async () => {
		const data = csv()
		const { signature } = await signCades({ data, p12: seal.p12, passphrase: PASSWORD })

		const tampered = new Uint8Array(data)
		tampered[tampered.length - 2] = tampered[tampered.length - 2]! ^ 0x01

		const verdict = verifyCades({ data: tampered, signature })

		expect(verdict.signatureIntact).toBe(false)
		expect(verdict.failureReason).toBe("DIGEST_MISMATCH")
	})

	it("rejects a signature produced for a different file", async () => {
		// The transplant attack: a valid signature over OTHER bytes, presented
		// alongside this file.
		const { signature } = await signCades({
			data: new Uint8Array(Buffer.from("a different export entirely")),
			p12: seal.p12,
			passphrase: PASSWORD,
		})

		const verdict = verifyCades({ data: csv(), signature })

		expect(verdict.signatureIntact).toBe(false)
		expect(verdict.failureReason).toBe("DIGEST_MISMATCH")
	})

	it("reports chain trust separately from signature integrity", async () => {
		const data = csv()
		const { signature } = await signCades({ data, p12: seal.p12, passphrase: PASSWORD })

		const trusted = verifyCades({
			data,
			signature,
			anchors: TrustAnchorStore.fromPem([seal.caPem]),
		})
		expect(trusted.signatureIntact).toBe(true)
		expect(trusted.chainTrusted).toBe(true)

		// Same signature, anchors that do not include its CA. The signature is
		// still intact — the distinction a PKI deployment actually needs.
		const untrusted = verifyCades({
			data,
			signature,
			anchors: TrustAnchorStore.fromPem([other.caPem]),
		})
		expect(untrusted.signatureIntact).toBe(true)
		expect(untrusted.chainTrusted).toBe(false)
	})

	it("says 'not verified' rather than guessing when no anchors are configured", async () => {
		const data = csv()
		const { signature } = await signCades({ data, p12: seal.p12, passphrase: PASSWORD })

		const verdict = verifyCades({ data, signature, anchors: TrustAnchorStore.empty() })

		// Null, not false: an unconfigured deployment has not verified the
		// chain, which is different from having found it untrustworthy.
		expect(verdict.chainTrusted).toBeNull()
		expect(verdict.signatureIntact).toBe(true)
	})

	it("fails cleanly on a file that is not a signature at all", async () => {
		const verdict = verifyCades({
			data: csv(),
			signature: new Uint8Array(Buffer.from("%PDF-1.7\nnot a signature")),
		})

		expect(verdict.signatureIntact).toBe(false)
		expect(verdict.failureReason).toBe("MALFORMED_SIGNATURE")
		expect(verdict.certificate).toBeNull()
	})

	it("guards obviously-wrong uploads before parsing", async () => {
		expect(() => assertLooksLikeCades(new Uint8Array(Buffer.from("%PDF-1.7 ...")))).toThrow(
			CertificateError
		)
		expect(() => assertLooksLikeCades(new Uint8Array([0x30]))).toThrow(CertificateError)

		const { signature } = await signCades({ data: csv(), p12: seal.p12, passphrase: PASSWORD })
		expect(() => assertLooksLikeCades(signature)).not.toThrow()
	})

	it("signs bytes of any kind, including binary", async () => {
		// CAdES exists for the artefacts a PDF signature cannot cover, so the
		// input must not be assumed to be text.
		const binary = new Uint8Array(Array.from({ length: 4096 }, (_, index) => index % 256))
		const { signature } = await signCades({ data: binary, p12: seal.p12, passphrase: PASSWORD })

		expect(verifyCades({ data: binary, signature }).signatureIntact).toBe(true)
	})
})
