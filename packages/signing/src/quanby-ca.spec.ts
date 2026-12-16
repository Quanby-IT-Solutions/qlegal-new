/**
 * The Quanby Signing CA ceremony, exercised in a temp directory.
 *
 * Same functions `ca:init` and `ca:issue-enp` call. No network, no committed
 * key, and the private keys stay outside this repository.
 */

import { mkdtempSync, readdirSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import forge from "node-forge"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { certificateDerSha256, signingPackageRoot } from "./anchor-bundle.js"
import { parseP12 } from "./parse-p12.js"
import {
	certificateSerial,
	formatIssueLog,
	initQuanbyCa,
	issueEnpCertificate,
	issueEnpSigningKeyMaterial,
	issueSealCertificate,
	mintCa,
	QUANBY_CA_ORGANIZATION,
	SEAL_COMMON_NAME,
	SEAL_ORGANIZATION,
} from "./quanby-ca.js"
import { TrustAnchorStore } from "./trust-anchors.js"

const PASSPHRASE = "throwaway-ca-pass"
const P12_PASSPHRASE = "throwaway-enp-pass"
const CRL = "http://127.0.0.1/crl/quanby-test.crl"

const root = mkdtempSync(join(tmpdir(), "qsign-quanby-ca-"))
const keyDir = join(root, "keys")
const caDir = join(root, "ca")
const now = new Date("2026-06-01T00:00:00.000Z")
const validUntil = new Date("2027-06-01T00:00:00.000Z")

let issuedPath = ""

beforeAll(() => {
	initQuanbyCa({
		keyDir,
		outDir: caDir,
		passphrase: PASSPHRASE,
		crlUrl: CRL,
		now,
	})
	const issued = issueEnpCertificate({
		caDir,
		keyDir,
		keyPassphrase: PASSPHRASE,
		p12Passphrase: P12_PASSPHRASE,
		outPath: join(root, "enp.p12"),
		name: "Ada Notary",
		rollNumber: "29395",
		email: "ada@test.local",
		validUntil,
		now,
	})
	issuedPath = issued.outPath
})

afterAll(() => {
	// Temp files are outside the repo. Leaving them is harmless; nothing here
	// is a production key.
})

describe("initQuanbyCa", () => {
	it("writes encrypted PKCS#8 keys outside the certificate directory", () => {
		const rootKey = readFileSync(join(keyDir, "root.key.pem"), "utf8")
		const issuingKey = readFileSync(join(keyDir, "issuing.key.pem"), "utf8")
		expect(rootKey).toContain("BEGIN ENCRYPTED PRIVATE KEY")
		expect(issuingKey).toContain("BEGIN ENCRYPTED PRIVATE KEY")
		expect(rootKey).not.toContain("BEGIN RSA PRIVATE KEY")
		expect(forge.pki.decryptRsaPrivateKey(rootKey, PASSPHRASE)).toBeTruthy()

		const certNames = readdirSync(caDir)
		expect(certNames.sort()).toEqual(["issuing.pem", "manifest.json", "root.pem"])
		const certText = certNames.map(name => readFileSync(join(caDir, name), "utf8")).join("\n")
		expect(certText).not.toContain("PRIVATE KEY")
		for (const file of ["root.pem", "issuing.pem"]) {
			const certificate = forge.pki.certificateFromPem(readFileSync(join(caDir, file), "utf8"))
			const organization = certificate.subject.getField("O")?.value
			expect(organization).toBe(QUANBY_CA_ORGANIZATION)
		}
	})

	it("records DER fingerprints that the bundle loader accepts", () => {
		const loaded = loadBundleFrom(caDir)
		expect(loaded.pems).toHaveLength(2)
		const store = TrustAnchorStore.fromPem(loaded.pems)
		expect(store.isConfigured).toBe(true)
		expect(store.anchorCount).toBe(2)
	})
})

describe("issueEnpCertificate", () => {
	it("packages a leaf that chains to the throwaway CA and ends at valid-until", () => {
		const keystore = parseP12(readFileSync(issuedPath), P12_PASSPHRASE)
		expect(keystore.summary.subjectCommonName).toBe("Ada Notary")
		expect(keystore.summary.subjectDistinguishedName).toContain("29395")
		// An independently commissioned ENP is NOT part of the operator's
		// organization, and a subject that said so would misstate who performed
		// the notarial act. The roll number is the identifier that matters.
		expect(keystore.summary.subjectDistinguishedName).not.toContain(QUANBY_CA_ORGANIZATION)
		expect(keystore.summary.keyAlgorithm).toContain("3072")
		expect(keystore.summary.allowsDigitalSignature).toBe(true)
		expect(keystore.summary.validTo.getTime()).toBe(validUntil.getTime())
		expect(keystore.summary.validTo.getTime()).toBeLessThanOrEqual(validUntil.getTime())

		const store = TrustAnchorStore.fromPem([
			readFileSync(join(caDir, "root.pem"), "utf8"),
			readFileSync(join(caDir, "issuing.pem"), "utf8"),
		])
		expect(store.verifyChain(keystore.certificatePem, keystore.chainPem)).toBe(true)

		const log = formatIssueLog({
			subject: keystore.summary.subjectDistinguishedName,
			serialNumber: keystore.summary.serialNumber,
		})
		expect(log).toContain(keystore.summary.serialNumber)
		expect(log).not.toContain(P12_PASSPHRASE)
		expect(log).not.toContain(PASSPHRASE)
	})

	it("refuses a valid-until that is not after the clock", () => {
		expect(() =>
			issueEnpCertificate({
				caDir,
				keyDir,
				keyPassphrase: PASSPHRASE,
				p12Passphrase: P12_PASSPHRASE,
				outPath: join(root, "late.p12"),
				name: "Ada Notary",
				rollNumber: "29395",
				email: "ada@test.local",
				validUntil: now,
				now,
			})
		).toThrow(/--valid-until/)
	})

	it("refuses a key directory inside the repository", () => {
		expect(() =>
			initQuanbyCa({
				keyDir: join(signingPackageRoot(), "anchors"),
				outDir: caDir,
				passphrase: PASSPHRASE,
				crlUrl: CRL,
				now,
			})
		).toThrow(/inside the repository/)
	})
})

function loadBundleFrom(directory: string) {
	const manifest = JSON.parse(readFileSync(join(directory, "manifest.json"), "utf8")) as {
		certificates: Array<{ file: string; sha256: string }>
	}
	const pems = manifest.certificates.map(entry => {
		const pem = readFileSync(join(directory, entry.file), "utf8")
		expect(certificateDerSha256(pem)).toBe(entry.sha256)
		return pem
	})
	return { pems }
}

describe("issueSealCertificate", () => {
	/**
	 * The seal's subject is the one string in this package that ends up on every
	 * notarized document forever, and it cannot be corrected afterwards. These
	 * cases exist so a rename has to be deliberate.
	 */
	const seal = () =>
		issueSealCertificate({ caDir, keyDir, keyPassphrase: PASSPHRASE, validUntil, now })

	it("names the accredited facility in CN and the operator in O", () => {
		// A relying party reading a seal on a notarial instrument needs the
		// Supreme Court-accredited facility, not the company that runs it. The
		// two are different entities under a licensing agreement, so both appear
		// — in the fields that mean what they say.
		const leaf = forge.pki.certificateFromPem(seal().certificatePem)
		const field = (name: string) => leaf.subject.getField(name)?.value

		expect(field("CN")).toBe(SEAL_COMMON_NAME)
		expect(field("CN")).toBe("Quanby Legal")
		expect(field("O")).toBe(SEAL_ORGANIZATION)
		expect(field("OU")).toBe("Electronic Notarization Facility")
		expect(field("C")).toBe("PH")
	})

	it("does not name the operator as the facility", () => {
		// The regression this guards: the seal used to be issued as
		// "Quanby Solutions, Inc. organization seal", which put the operator
		// where the accredited facility belongs.
		const leaf = forge.pki.certificateFromPem(seal().certificatePem)
		expect(leaf.subject.getField("CN")?.value).not.toContain(QUANBY_CA_ORGANIZATION)
	})

	it("chains to the CA and carries a signing key usage", () => {
		const issued = seal()
		const anchors = TrustAnchorStore.fromPem([
			readFileSync(join(caDir, "root.pem"), "utf8"),
			readFileSync(join(caDir, "issuing.pem"), "utf8"),
		])

		expect(anchors.verifyChain(issued.certificatePem, issued.chainPem)).toBe(true)
		expect(issued.chainPem).toHaveLength(2)

		const leaf = forge.pki.certificateFromPem(issued.certificatePem)
		const keyUsage = leaf.extensions.find(e => e.name === "keyUsage")
		expect(keyUsage?.digitalSignature).toBe(true)
		expect(leaf.extensions.find(e => e.name === "basicConstraints")?.cA).toBe(false)
		expect(leaf.validity.notAfter.getTime()).toBe(validUntil.getTime())
	})

	it("hands back a private key it does not retain", () => {
		// The script wraps this immediately under a KEK. The contract is that it
		// comes out once, as PKCS#8, and the caller owns it from there.
		expect(seal().privateKeyPem).toContain("PRIVATE KEY")
	})
})

describe("certificate serial", () => {
	it("reads the serial INTEGER from the certificate DER itself", () => {
		const keys = forge.pki.rsa.generateKeyPair(2048)
		const serial = certificateSerial()
		const cert = selfSigned(keys, serial)
		const parsed = serialIntegerFromPem(forge.pki.certificateToPem(cert))
		expect(parsed.hex).toBe(serial)
		expect(parsed.bytes.length).toBe(16)
		expect(parsed.bytes[0]).toBeGreaterThanOrEqual(0x01)
		expect(parsed.bytes[0]).toBeLessThanOrEqual(0x7f)
	})

	it("encodes every serial as 16 minimal positive DER octets", () => {
		for (let i = 0; i < 4096; i++) {
			const serial = certificateSerial()
			expect(serial).toMatch(/^[0-9a-f]{32}$/)
			const first = Number.parseInt(serial.slice(0, 2), 16)
			expect(first).toBeGreaterThanOrEqual(0x01)
			expect(first).toBeLessThanOrEqual(0x7f)
			expect(integerContentHex(serial)).toBe(serial)
		}
	})

	it("fails the chain check when a forced leading 0x00 is followed by a low byte", () => {
		// node-forge asn1.toDer strips exactly one leading 0x00 when the next
		// byte is below 0x80. serial() used to be "00" plus 16 random bytes, so
		// signing already stripped one zero. A first random byte of 0x00 left
		// another. When the byte after that was also below 0x80 (1 in 512),
		// verification stripped it again and the signature no longer matched.
		// A following byte at or above 0x80 keeps the remaining 0x00, which is
		// the legal positive encoding, and the signature holds.
		const keys = forge.pki.rsa.generateKeyPair(2048)
		const broken = selfSigned(keys, `000011${"22".repeat(14)}`)
		const held = selfSigned(keys, `000080${"22".repeat(14)}`)

		expect(broken.serialNumber.toLowerCase().startsWith("0011")).toBe(true)
		expect(signatureHolds(broken)).toBe(false)
		expect(
			TrustAnchorStore.fromPem([forge.pki.certificateToPem(broken)]).verifyChain(
				forge.pki.certificateToPem(broken)
			)
		).toBe(false)

		expect(held.serialNumber.toLowerCase().startsWith("0080")).toBe(true)
		expect(signatureHolds(held)).toBe(true)
		expect(broken.serialNumber.toLowerCase().startsWith("00")).toBe(true)
		expect(Number.parseInt(broken.serialNumber.slice(2, 4), 16)).toBeLessThan(0x80)
		expect(
			TrustAnchorStore.fromPem([forge.pki.certificateToPem(held)]).verifyChain(
				forge.pki.certificateToPem(held)
			)
		).toBe(true)
	})

	it("chain-verifies many CA, ENP, seal, and custody certificates", () => {
		const count = 12
		const notBefore = new Date(now.getTime() - 60_000)
		for (let i = 0; i < count; i++) {
			const minted = mintCa({
				commonName: `Probe CA ${i}`,
				pathLen: 0,
				notBefore,
				notAfter: validUntil,
				crlUrl: CRL,
			})
			const pem = forge.pki.certificateToPem(minted.certificate)
			expect(TrustAnchorStore.fromPem([pem]).verifyChain(pem)).toBe(true)
			expect(minimalSerial(pem)).toBe(true)
		}

		const anchors = TrustAnchorStore.fromPem([
			readFileSync(join(caDir, "root.pem"), "utf8"),
			readFileSync(join(caDir, "issuing.pem"), "utf8"),
		])
		const issuingKeyPem = readFileSync(join(keyDir, "issuing.key.pem"), "utf8")
		const issuingCertPem = readFileSync(join(caDir, "issuing.pem"), "utf8")
		const rootCertPem = readFileSync(join(caDir, "root.pem"), "utf8")

		for (let i = 0; i < count; i++) {
			const enp = issueEnpCertificate({
				caDir,
				keyDir,
				keyPassphrase: PASSPHRASE,
				p12Passphrase: P12_PASSPHRASE,
				outPath: join(root, `batch-enp-${i}.p12`),
				name: `Batch Notary ${i}`,
				rollNumber: String(30000 + i),
				email: `batch-${i}@test.local`,
				validUntil,
				now,
			})
			const keystore = parseP12(readFileSync(enp.outPath), P12_PASSPHRASE)
			expect(anchors.verifyChain(keystore.certificatePem, keystore.chainPem)).toBe(true)
			expect(minimalSerial(keystore.certificatePem)).toBe(true)

			const seal = issueSealCertificate({
				caDir,
				keyDir,
				keyPassphrase: PASSPHRASE,
				validUntil,
				now,
			})
			expect(anchors.verifyChain(seal.certificatePem, seal.chainPem)).toBe(true)
			expect(minimalSerial(seal.certificatePem)).toBe(true)

			const custody = issueEnpSigningKeyMaterial({
				issuingCertPem,
				rootCertPem,
				encryptedIssuingKeyPem: issuingKeyPem,
				keyPassphrase: PASSPHRASE,
				name: `Custody Notary ${i}`,
				rollNumber: String(40000 + i),
				email: `custody-${i}@test.local`,
				validUntil,
				now,
			})
			expect(anchors.verifyChain(custody.certificatePem, custody.chainPem)).toBe(true)
			expect(minimalSerial(custody.certificatePem)).toBe(true)
		}
	})
})

function serialIntegerFromPem(pem: string): { hex: string; bytes: number[] } {
	const body = forge.pem.decode(pem)[0]?.body
	if (!body) throw new Error("PEM has no certificate body")
	const certificate = forge.asn1.fromDer(body)
	const tbs = asAsn1(certificate.value[0])
	if (!Array.isArray(tbs.value)) throw new Error("TBSCertificate is missing")
	const first = asAsn1(tbs.value[0])
	const serialNode = asAsn1(
		first.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC ? tbs.value[1] : first
	)
	if (serialNode.type !== forge.asn1.Type.INTEGER || typeof serialNode.value !== "string") {
		throw new Error("Certificate serial INTEGER was not found")
	}
	const raw = serialNode.value
	return {
		hex: forge.util.bytesToHex(raw),
		bytes: [...raw].map(char => char.charCodeAt(0)),
	}
}

function asAsn1(node: forge.asn1.Asn1 | string | undefined): forge.asn1.Asn1 {
	if (!node || typeof node === "string") throw new Error("ASN.1 node is missing")
	return node
}

function integerContentHex(serialHex: string): string {
	const der = forge.asn1.toDer(
		forge.asn1.create(
			forge.asn1.Class.UNIVERSAL,
			forge.asn1.Type.INTEGER,
			false,
			forge.util.hexToBytes(serialHex)
		)
	)
	const bytes = der.getBytes()
	const length = bytes.charCodeAt(1)
	return forge.util.bytesToHex(bytes.substring(2, 2 + length))
}

function minimalSerial(pem: string): boolean {
	const serial = forge.pki.certificateFromPem(pem).serialNumber.toLowerCase()
	if (!/^[0-9a-f]{32}$/.test(serial)) return false
	const first = Number.parseInt(serial.slice(0, 2), 16)
	return first >= 0x01 && first <= 0x7f && integerContentHex(serial) === serial
}

function selfSigned(keys: forge.pki.rsa.KeyPair, serialHex: string): forge.pki.Certificate {
	const cert = forge.pki.createCertificate()
	cert.publicKey = keys.publicKey
	cert.serialNumber = serialHex
	cert.validity.notBefore = new Date("2026-01-01T00:00:00Z")
	cert.validity.notAfter = new Date("2027-01-01T00:00:00Z")
	const subject = [
		{ name: "commonName", value: "serial-probe" },
		{ name: "countryName", value: "PH" },
	]
	cert.setSubject(subject)
	cert.setIssuer(subject)
	cert.setExtensions([{ name: "basicConstraints", cA: true, critical: true }])
	cert.sign(keys.privateKey, forge.md.sha256.create())
	return forge.pki.certificateFromPem(forge.pki.certificateToPem(cert))
}

function signatureHolds(cert: forge.pki.Certificate): boolean {
	try {
		return cert.verify(cert)
	} catch {
		return false
	}
}
