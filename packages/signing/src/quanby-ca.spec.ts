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
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { certificateDerSha256, signingPackageRoot } from "./anchor-bundle.js"
import { parseP12 } from "./parse-p12.js"
import {
	certificateSerialFromRandomBytes,
	formatIssueLog,
	initQuanbyCa,
	issueEnpCertificate,
	issueSealCertificate,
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

describe("certificate serial encoding", () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	it("strips a leading 0x00 byte so the INTEGER is minimal, and the leaf chains", () => {
		// 0x67 is below 0x80, so a 00 prefix would be non-minimal — the
		// encoding that used to make certificate-of-completion compare
		// 006753DB… from the keystore with 6753DB… from the parsed CMS cert.
		const random = bytesFromHex("006753DB" + "A1B2C3D4E5F60718" + "9A0B0C0D")
		expect(certificateSerialFromRandomBytes(random)).toBe("6753dba1b2c3d4e5f607189a0b0c0d")
		expectMinimalPositiveDerInteger(certificateSerialFromRandomBytes(random))

		const issued = issueLeafWithForcedSerialBytes(random)
		expect(issued.serialNumber).toBe("6753DBA1B2C3D4E5F607189A0B0C0D")
		expect(derSerialContentHex(issued.certificatePem)).toBe(issued.serialNumber)
		expectMinimalPositiveDerInteger(derSerialContentHex(issued.certificatePem))
		expect(issued.chains).toBe(true)
	})

	it("prefixes 00 only when the first byte has its high bit set, and the leaf chains", () => {
		const random = bytesFromHex("A16753DB" + "A1B2C3D4E5F60718" + "9A0B0C0D")
		expect(certificateSerialFromRandomBytes(random)).toBe("00a16753dba1b2c3d4e5f607189a0b0c0d")
		expectMinimalPositiveDerInteger(certificateSerialFromRandomBytes(random))

		const issued = issueLeafWithForcedSerialBytes(random)
		expect(issued.serialNumber).toBe("00A16753DBA1B2C3D4E5F607189A0B0C0D")
		expect(derSerialContentHex(issued.certificatePem)).toBe(issued.serialNumber)
		expectMinimalPositiveDerInteger(derSerialContentHex(issued.certificatePem))
		expect(issued.chains).toBe(true)
	})

	it("keeps a leading 00 when the next byte is ≥ 0x80, and never emits 00 followed by a low byte", () => {
		const leadingZeroThenHigh = bytesFromHex("008053DB" + "A1B2C3D4E5F60718" + "9A0B0C0D")
		expect(certificateSerialFromRandomBytes(leadingZeroThenHigh)).toBe(
			"008053dba1b2c3d4e5f607189a0b0c0d"
		)
		expectMinimalPositiveDerInteger(certificateSerialFromRandomBytes(leadingZeroThenHigh))

		const alreadyMinimal = bytesFromHex("6753DB00" + "A1B2C3D4E5F60718" + "9A0B0C0D")
		expect(certificateSerialFromRandomBytes(alreadyMinimal)).toBe(
			"6753db00a1b2c3d4e5f607189a0b0c0d"
		)
		expectMinimalPositiveDerInteger(certificateSerialFromRandomBytes(alreadyMinimal))
	})

	it("refuses an all-zero value", () => {
		expect(() => certificateSerialFromRandomBytes(bytesFromHex("00".repeat(16)))).toThrow(
			/non-zero/
		)
	})
})

function bytesFromHex(hex: string): string {
	return forge.util.hexToBytes(hex)
}

/** Content octets of the serial INTEGER in the certificate's DER, not the in-memory hex. */
function derSerialContentHex(certificatePem: string): string {
	const block = certificatePem.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/)
	if (!block) throw new Error("expected a PEM certificate")
	const body = block[0]
		.replace(/-----BEGIN CERTIFICATE-----/, "")
		.replace(/-----END CERTIFICATE-----/, "")
		.replace(/\s+/g, "")
	const cert = forge.asn1.fromDer(forge.util.decode64(body))
	const tbs = (cert.value as forge.asn1.Asn1[])[0]
	if (!tbs) throw new Error("expected a TBS certificate")
	const fields = tbs.value as forge.asn1.Asn1[]
	const serial = fields[0]?.type === forge.asn1.Type.INTEGER ? fields[0] : fields[1]
	if (!serial || serial.type !== forge.asn1.Type.INTEGER) {
		throw new Error("expected a serial INTEGER in the TBS certificate")
	}
	return forge.util.bytesToHex(serial.value as string).toUpperCase()
}

function expectMinimalPositiveDerInteger(hex: string): void {
	const clean = hex.trim().toLowerCase()
	expect(clean).toMatch(/^[0-9a-f]+$/)
	expect(clean.length % 2).toBe(0)
	const octets = []
	for (let i = 0; i < clean.length; i += 2) {
		octets.push(Number.parseInt(clean.slice(i, i + 2), 16))
	}
	expect(octets.length).toBeGreaterThan(0)
	expect(octets.length).toBeLessThanOrEqual(20)
	expect(octets.some(byte => byte !== 0)).toBe(true)
	if (octets[0] === 0) {
		expect(octets.length).toBeGreaterThan(1)
		expect(octets[1]).toBeGreaterThanOrEqual(0x80)
	} else {
		expect(octets[0]).toBeLessThan(0x80)
	}
}

/**
 * Issue a seal leaf whose `serial()` call is fed `bytes`, then verify it
 * chains to the throwaway CA from `beforeAll`. `getBytesSync(16)` is the
 * serial RNG; other lengths are left alone so RSA key generation still works.
 */
function issueLeafWithForcedSerialBytes(bytes: string): {
	serialNumber: string
	certificatePem: string
	chains: boolean
} {
	const real = forge.random.getBytesSync.bind(forge.random)
	const spy = vi.spyOn(forge.random, "getBytesSync").mockImplementation((count: number) => {
		if (count === 16) return bytes
		return real(count)
	})
	try {
		const issued = issueSealCertificate({
			caDir,
			keyDir,
			keyPassphrase: PASSPHRASE,
			validUntil,
			now,
		})
		const anchors = TrustAnchorStore.fromPem([
			readFileSync(join(caDir, "root.pem"), "utf8"),
			readFileSync(join(caDir, "issuing.pem"), "utf8"),
		])
		return {
			serialNumber: issued.serialNumber,
			certificatePem: issued.certificatePem,
			chains: anchors.verifyChain(issued.certificatePem, issued.chainPem),
		}
	} finally {
		spy.mockRestore()
	}
}
