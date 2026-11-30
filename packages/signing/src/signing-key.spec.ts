/**
 * PAdES and CAdES through a SigningKey, beside the legacy PKCS#12 wrapper.
 *
 * Both paths have to verify, not merely look like a signature. The private
 * key is loaded for each sign() and released even when signing throws.
 */

import { execFileSync } from "node:child_process"
import { createHash, createPublicKey, verify as cryptoVerify } from "node:crypto"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import forge from "node-forge"
import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { beforeAll, describe, expect, it } from "vitest"

import { signCades, verifyCades } from "./cades.js"
import { releaseKeystore, SessionKeystoreSource } from "./keystore-custody.js"
import { parseP12, summarizeCertificate } from "./parse-p12.js"
import { signPdfPades } from "./sign-pades.js"
import { assertCmsAttributeDigest, detachedCms } from "./signing-key-signer.js"
import { keystoreSigningKey } from "./signing-key.js"
import { TrustAnchorStore } from "./trust-anchors.js"
import { CertificateError, type CertificateSource, type ParsedKeystore } from "./types.js"
import { verifyPadesSignatures } from "./verify-pades.js"

const PASSWORD = "signing-key-pass"
const SHA256_OID = Buffer.from([0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01])

let p12: Uint8Array
let pdf: Uint8Array
let fingerprint: string

function buildKeystore(): Uint8Array {
	const now = Date.now()
	const caKeys = forge.pki.rsa.generateKeyPair(2048)
	const ca = forge.pki.createCertificate()
	ca.publicKey = caKeys.publicKey
	ca.serialNumber = "01"
	ca.validity.notBefore = new Date(now - 86_400_000)
	ca.validity.notAfter = new Date(now + 10 * 86_400_000)
	const caName = [
		{ shortName: "CN", value: "SigningKey CA" },
		{ shortName: "C", value: "PH" },
	]
	ca.setSubject(caName)
	ca.setIssuer(caName)
	ca.setExtensions([{ name: "basicConstraints", cA: true }])
	ca.sign(caKeys.privateKey, forge.md.sha256.create())

	const leafKeys = forge.pki.rsa.generateKeyPair(2048)
	const leaf = forge.pki.createCertificate()
	leaf.publicKey = leafKeys.publicKey
	leaf.serialNumber = "0b"
	leaf.validity.notBefore = new Date(now - 3600_000)
	leaf.validity.notAfter = new Date(now + 10 * 86_400_000)
	leaf.setSubject([
		{ shortName: "CN", value: "SigningKey Signer" },
		{ shortName: "C", value: "PH" },
	])
	leaf.setIssuer(caName)
	leaf.setExtensions([
		{ name: "basicConstraints", cA: false },
		{ name: "keyUsage", critical: true, digitalSignature: true },
	])
	leaf.sign(caKeys.privateKey, forge.md.sha256.create())

	const der = forge.asn1
		.toDer(
			forge.pkcs12.toPkcs12Asn1(leafKeys.privateKey, [leaf, ca], PASSWORD, { algorithm: "3des" })
		)
		.getBytes()
	return new Uint8Array(Buffer.from(der, "binary"))
}

async function samplePdf(): Promise<Uint8Array> {
	const document = await PDFDocument.create()
	const font = await document.embedFont(StandardFonts.Helvetica)
	const page = document.addPage([595.28, 841.89])
	page.drawText("SigningKey", { x: 50, y: 700, size: 12, font, color: rgb(0, 0, 0) })
	return document.save()
}

/** Leaf fingerprint and digest OID, the parts of a CMS that must match across paths. */
function cmsProfile(signature: Uint8Array): { fingerprint: string; sha256: boolean } {
	const der = Buffer.from(signature)
	const message = forge.pkcs7.messageFromAsn1(
		forge.asn1.fromDer(der.toString("binary"))
	) as forge.pkcs7.PkcsSignedData & { certificates?: forge.pki.Certificate[] }
	const certificate = message.certificates?.[0]
	if (!certificate) throw new Error("CMS has no signer certificate")
	const certDer = Buffer.from(
		forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes(),
		"binary"
	)
	return {
		fingerprint: createHash("sha256").update(certDer).digest("hex").toUpperCase(),
		sha256: der.includes(SHA256_OID),
	}
}

/**
 * Cryptographic check of a detached CMS: the message-digest attribute matches
 * the content, and the RSA signature verifies over the authenticated attributes.
 */
function verifyDetachedCms(
	signature: Uint8Array,
	content: Uint8Array,
	expectedFingerprint: string
) {
	const message = forge.pkcs7.messageFromAsn1(
		forge.asn1.fromDer(Buffer.from(signature).toString("binary"))
	) as forge.pkcs7.PkcsSignedData & {
		rawCapture?: { signature?: string; authenticatedAttributes?: unknown[] }
		certificates?: forge.pki.Certificate[]
	}
	const capture = message.rawCapture
	const certificate = message.certificates?.[0]
	expect(capture?.signature).toBeTruthy()
	expect(certificate).toBeTruthy()

	const attributes = capture?.authenticatedAttributes
	expect(Array.isArray(attributes)).toBe(true)
	const attributeSet = forge.asn1.create(
		forge.asn1.Class.UNIVERSAL,
		forge.asn1.Type.SET,
		true,
		attributes as forge.asn1.Asn1[]
	)
	const attributeDer = forge.asn1.toDer(attributeSet).getBytes()
	const expectedDigest = createHash("sha256").update(content).digest("hex")

	let messageDigestHex: string | null = null
	for (const attribute of attributes as Array<{ value?: unknown }>) {
		const value = attribute.value as Array<{ value?: unknown }> | undefined
		const oid = value?.[0]?.value
		if (typeof oid !== "string") continue
		if (forge.asn1.derToOid(oid) !== forge.pki.oids.messageDigest) continue
		const digestSet = value?.[1]?.value as Array<{ value?: unknown }> | undefined
		const digest = digestSet?.[0]?.value
		if (typeof digest === "string") messageDigestHex = forge.util.bytesToHex(digest)
	}
	expect(messageDigestHex).toBe(expectedDigest)

	const digest = forge.md.sha256.create()
	digest.update(attributeDer)
	const publicKey = certificate!.publicKey as forge.pki.rsa.PublicKey
	expect(publicKey.verify(digest.digest().bytes(), capture!.signature!)).toBe(true)
	expect(cmsProfile(signature).fingerprint).toBe(expectedFingerprint)
}

function pdfStructure(bytes: Uint8Array) {
	const text = Buffer.from(bytes).toString("latin1")
	const match = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/.exec(text)
	const byteRange = match
		? [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])]
		: []
	const gapStart = (byteRange[0] ?? 0) + (byteRange[1] ?? 0)
	const gapEnd = byteRange[2] ?? 0
	const hex = /<([0-9A-Fa-f]+)>/.exec(text.slice(gapStart, gapEnd))?.[1] ?? ""
	const contents = Buffer.from(hex.replace(/(?:00)+$/, ""), "hex")
	return {
		subfilter: text.includes("/ETSI.CAdES.detached"),
		byteRangeLength: byteRange.length,
		coversEnd: byteRange.length === 4 && byteRange[2]! + byteRange[3]! === bytes.byteLength,
		...cmsProfile(contents),
	}
}

beforeAll(async () => {
	p12 = buildKeystore()
	pdf = await samplePdf()
	const keystore = parseP12(p12, PASSWORD)
	fingerprint = keystore.summary.fingerprintSha256
	releaseKeystore(keystore)
}, 60_000)

describe("SigningKey", () => {
	it("signs PAdES through the key and through the PKCS#12 wrapper, and both verify", async () => {
		const source = new SessionKeystoreSource(p12, PASSWORD)
		const signingKey = await keystoreSigningKey(source)
		const certificate = summarizeCertificate(
			forge.pki.certificateFromPem(signingKey.certificatePem)
		)

		const viaKey = await signPdfPades({ pdf, signingKey, certificate })
		const viaP12 = await signPdfPades({ pdf, p12, passphrase: PASSWORD, certificate })

		for (const signed of [viaKey, viaP12]) {
			const verdict = verifyPadesSignatures(signed.bytes, { anchors: TrustAnchorStore.empty() })
			expect(verdict.signatures).toHaveLength(1)
			expect(verdict.signatures[0]!.signatureIntact).toBe(true)
			expect(verdict.signatures[0]!.certificate?.fingerprintSha256).toBe(fingerprint)
			expect(verdict.signatures[0]!.certificate?.subjectCommonName).toBe("SigningKey Signer")
		}

		const keyShape = pdfStructure(viaKey.bytes)
		const p12Shape = pdfStructure(viaP12.bytes)
		expect(keyShape).toEqual(p12Shape)
		expect(keyShape.subfilter).toBe(true)
		expect(keyShape.byteRangeLength).toBe(4)
		expect(keyShape.coversEnd).toBe(true)
		expect(keyShape.sha256).toBe(true)
		expect(keyShape.fingerprint).toBe(fingerprint)
	})

	it("signs CAdES through the key and through the PKCS#12 wrapper, and both verify", async () => {
		const data = new Uint8Array(Buffer.from("id,name\n1,SigningKey\n"))
		const signingKey = await keystoreSigningKey(new SessionKeystoreSource(p12, PASSWORD))
		const viaKey = await signCades({ data, signingKey })
		const viaP12 = await signCades({ data, p12, passphrase: PASSWORD })

		for (const signed of [viaKey, viaP12]) {
			expect(signed.signature[0]).toBe(0x30)
			expect(signed.certificate.fingerprintSha256).toBe(fingerprint)
			verifyDetachedCms(signed.signature, data, fingerprint)
		}

		expect(cmsProfile(viaKey.signature)).toEqual(cmsProfile(viaP12.signature))
		expect(cmsProfile(viaKey.signature).sha256).toBe(true)
	})

	it("loads the keystore once at construction and again for every sign()", async () => {
		let loads = 0
		const inner = new SessionKeystoreSource(p12, PASSWORD)
		const source: CertificateSource = {
			kind: "session-keystore",
			load: async () => {
				loads += 1
				return inner.load()
			},
		}

		const signingKey = await keystoreSigningKey(source)
		expect(loads).toBe(1)
		expect(signingKey.algorithm).toMatch(/^RSA-/)
		expect(signingKey.certificatePem).toContain("BEGIN CERTIFICATE")

		const digest = createHash("sha256").update("one").digest()
		await signingKey.sign(digest)
		await signingKey.sign(digest)
		expect(loads).toBe(3)
	})

	it("releases the private key when signing throws", async () => {
		let loaded: ParsedKeystore | undefined
		const source: CertificateSource = {
			kind: "session-keystore",
			load: () => {
				loaded = {
					certificatePem: "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n",
					certificateDer: new Uint8Array(),
					privateKeyPem:
						"-----BEGIN RSA PRIVATE KEY-----\nnot-a-key\n-----END RSA PRIVATE KEY-----\n",
					chainPem: [],
					summary: {
						subjectCommonName: null,
						subjectDistinguishedName: "",
						issuerCommonName: null,
						issuerDistinguishedName: "",
						serialNumber: "",
						validFrom: new Date(0),
						validTo: new Date(0),
						keyAlgorithm: "RSA-2048",
						fingerprintSha256: "",
						ocspUrls: [],
						crlUrls: [],
						allowsDigitalSignature: true,
					},
				}
				return Promise.resolve(loaded)
			},
		}

		const signingKey = await keystoreSigningKey(source)
		await expect(signingKey.sign(new Uint8Array(32))).rejects.toBeInstanceOf(CertificateError)
		expect(loaded?.privateKeyPem).toBe("")
	})

	it("rejects a non-RSA key with CertificateError instead of crashing", async () => {
		let loaded: ParsedKeystore | undefined
		const source: CertificateSource = {
			kind: "session-keystore",
			load: () => {
				loaded = {
					certificatePem: "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n",
					certificateDer: new Uint8Array(),
					privateKeyPem:
						"-----BEGIN EC PRIVATE KEY-----\nMIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQg\n-----END EC PRIVATE KEY-----\n",
					chainPem: [],
					summary: {
						subjectCommonName: "EC",
						subjectDistinguishedName: "CN=EC",
						issuerCommonName: null,
						issuerDistinguishedName: "",
						serialNumber: "01",
						validFrom: new Date(0),
						validTo: new Date(0),
						keyAlgorithm: "unknown",
						fingerprintSha256: "",
						ocspUrls: [],
						crlUrls: [],
						allowsDigitalSignature: true,
					},
				}
				return Promise.resolve(loaded)
			},
		}

		const signingKey = await keystoreSigningKey(source)
		expect(signingKey.algorithm).toBe("unknown")
		await expect(signingKey.sign(new Uint8Array(32))).rejects.toMatchObject({
			name: "CertificateError",
			code: "UNSUPPORTED_KEY",
		})
		expect(loaded?.privateKeyPem).toBe("")
	})

	it("refuses a digest that is not the 32-byte SHA-256 of the signed attributes", async () => {
		const signingKey = await keystoreSigningKey(new SessionKeystoreSource(p12, PASSWORD))
		await expect(signingKey.sign(new Uint8Array(31))).rejects.toMatchObject({
			name: "CertificateError",
			code: "MALFORMED",
		})
	})
})

const SIGNING_CERTIFICATE_V2 = "1.2.840.113549.1.9.16.2.47"

function asn1Children(node: forge.asn1.Asn1): forge.asn1.Asn1[] {
	return Array.isArray(node.value) ? (node.value as forge.asn1.Asn1[]) : []
}

function derOf(node: forge.asn1.Asn1): Buffer {
	return Buffer.from(forge.asn1.toDer(node).getBytes(), "binary")
}

function signedAttributesOf(cms: Uint8Array): forge.asn1.Asn1 {
	const root = forge.asn1.fromDer(Buffer.from(cms).toString("binary"))
	const signedData = asn1Children(asn1Children(root)[1]!)[0]!
	const sets = asn1Children(signedData).filter(node => node.type === forge.asn1.Type.SET)
	const signerInfo = asn1Children(sets[sets.length - 1]!)[0]!
	const signedAttrs = asn1Children(signerInfo).find(
		node => node.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && node.type === 0
	)
	if (!signedAttrs) throw new Error("CMS has no signed attributes")
	return signedAttrs
}

function attributeValue(signedAttrs: forge.asn1.Asn1, oid: string): forge.asn1.Asn1 | undefined {
	for (const attribute of asn1Children(signedAttrs)) {
		const [type, values] = asn1Children(attribute)
		if (!type || typeof type.value !== "string") continue
		if (forge.asn1.derToOid(type.value) !== oid) continue
		return asn1Children(values!)[0]
	}
	return undefined
}

function certificateIdentity(pem: string): {
	der: Buffer
	issuer: forge.asn1.Asn1
	serial: forge.asn1.Asn1
} {
	const der = Buffer.from(forge.pki.pemToDer(pem).getBytes(), "binary")
	const certificate = forge.asn1.fromDer(der.toString("binary"))
	const fields = asn1Children(asn1Children(certificate)[0]!)
	const versionPresent = fields[0]?.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC
	return {
		der,
		serial: fields[versionPresent ? 1 : 0]!,
		issuer: fields[versionPresent ? 3 : 2]!,
	}
}

function cmsCertificateSerials(cms: Uint8Array): string[] {
	const root = forge.asn1.fromDer(Buffer.from(cms).toString("binary"))
	const signedData = asn1Children(asn1Children(root)[1]!)[0]!
	const certificates = asn1Children(signedData).find(
		node => node.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && node.type === 0
	)
	return asn1Children(certificates!).map(certificate =>
		forge.pki.certificateFromAsn1(certificate).serialNumber.toLowerCase()
	)
}

function pdfCms(bytes: Uint8Array, byteRange: number[]): Buffer {
	const text = Buffer.from(bytes).toString("latin1")
	const gapStart = byteRange[0]! + byteRange[1]!
	const gapEnd = byteRange[2]!
	const hex = /<([0-9A-Fa-f]+)>/.exec(text.slice(gapStart, gapEnd))?.[1] ?? ""
	const der = Buffer.from(hex.replace(/(?:00)+$/, ""), "hex")
	return der.subarray(0, derLength(der))
}

function utcSeconds(date: Date): string {
	return date.toISOString().replace(/\.\d{3}Z$/, "Z")
}

function pdfDate(bytes: Uint8Array, byteRange: number[]): Date {
	const text = Buffer.from(bytes).toString("latin1")
	const gapEnd = byteRange[2] ?? 0
	const after = text.slice(gapEnd, gapEnd + 800)
	const match = /\/M\s*\(D:(\d{14})Z\)/.exec(after)
	if (!match?.[1]) throw new Error("signature dictionary has no /M")
	const raw = match[1]
	return new Date(
		`${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}T${raw.slice(8, 10)}:${raw.slice(10, 12)}:${raw.slice(12, 14)}Z`
	)
}

/** A PDF whose only job is to carry a CMS and an `/M` the verifier can see. */
function pdfAroundCms(cms: Uint8Array, m: string): Uint8Array {
	const contents = `<${Buffer.from(cms).toString("hex")}>`
	const rangePlaceholder = "/ByteRange [0 0000000000 0000000000 0000000000]"
	const prefix = `%PDF-1.4\n1 0 obj\n<< /Type /Sig /M (${m}) ${rangePlaceholder} /Contents `
	const suffix = " >>\nendobj\n"
	const pdf = Buffer.concat([Buffer.from(prefix), Buffer.from(contents), Buffer.from(suffix)])
	const contentsStart = prefix.length
	const contentsEnd = contentsStart + contents.length
	const actual = `/ByteRange [0 ${contentsStart} ${contentsEnd} ${pdf.length - contentsEnd}]`
	if (actual.length > rangePlaceholder.length) throw new Error("byte range placeholder too short")
	pdf.write(
		actual.padEnd(rangePlaceholder.length, " "),
		Buffer.from(prefix).indexOf(rangePlaceholder),
		"latin1"
	)
	return new Uint8Array(pdf)
}

function derLength(der: Buffer): number {
	const lengthByte = der[1]!
	if (lengthByte < 0x80) return 2 + lengthByte
	const count = lengthByte & 0x7f
	let length = 0
	for (let index = 0; index < count; index++) length = (length << 8) | der[2 + index]!
	return 2 + count + length
}

function expectSigningCertificateV2(
	cms: Uint8Array,
	certificatePem: string,
	profile: "pades" | "cades"
): void {
	const signedAttrs = signedAttributesOf(cms)
	const attributes = asn1Children(signedAttrs)
	const oids = attributes.map(attribute => {
		const type = asn1Children(attribute)[0]
		return forge.asn1.derToOid(type!.value as string)
	})
	expect(oids.filter(oid => oid === SIGNING_CERTIFICATE_V2)).toHaveLength(1)
	expect(oids).toContain(forge.pki.oids.contentType)
	expect(oids).toContain(forge.pki.oids.messageDigest)
	if (profile === "cades") expect(oids).toContain(forge.pki.oids.signingTime)
	else expect(oids).not.toContain(forge.pki.oids.signingTime)
	expect(attributeValue(signedAttrs, forge.pki.oids.contentType as string)?.value).toBe(
		forge.asn1.oidToDer(forge.pki.oids.data as string).getBytes()
	)

	const identity = certificateIdentity(certificatePem)
	const signingCertificate = attributeValue(signedAttrs, SIGNING_CERTIFICATE_V2)!
	const essCertId = asn1Children(asn1Children(signingCertificate)[0]!)[0]!
	const [hashOrAlgorithm, issuerSerial] = asn1Children(essCertId)
	expect(hashOrAlgorithm!.type).toBe(forge.asn1.Type.OCTETSTRING)
	expect(Buffer.from(hashOrAlgorithm!.value as string, "binary")).toEqual(
		createHash("sha256").update(identity.der).digest()
	)
	const [generalNames, serial] = asn1Children(issuerSerial!)
	const directoryName = asn1Children(generalNames!)[0]!
	expect(directoryName.tagClass).toBe(forge.asn1.Class.CONTEXT_SPECIFIC)
	expect(directoryName.type).toBe(4)
	expect(derOf(asn1Children(directoryName)[0]!)).toEqual(derOf(identity.issuer))
	expect(derOf(serial!)).toEqual(derOf(identity.serial))

	const stored = derOf(signedAttrs)
	const retagged = Buffer.from(stored)
	retagged[0] = 0x31
	const reencoded = derOf(
		forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SET, true, attributes)
	)
	expect(reencoded).toEqual(retagged)
	const sorted = [...attributes].sort((left, right) => derOf(left).compare(derOf(right)))
	expect(attributes.map(derOf)).toEqual(sorted.map(derOf))
}

/**
 * Independent CMS check without the openssl CLI (missing on Windows dev machines, which is what
 * failed these specs): the messageDigest attribute must be SHA-256 of the content, and the
 * signature must verify over the DER SET OF the signed attributes with the signer key.
 */
function nodeCmsVerify(content: Buffer, cms: Buffer, certificatePem: string): void {
	const root = forge.asn1.fromDer(cms.toString("binary"))
	const signedData = asn1Children(asn1Children(root)[1]!)[0]!
	const signerInfos = asn1Children(signedData).at(-1)!
	const signerInfo = asn1Children(asn1Children(signerInfos)[0]!)
	const digestAlgorithm = asn1Children(signerInfo[2]!)[0]!
	expect(forge.asn1.derToOid(digestAlgorithm.value as string)).toBe(forge.pki.oids.sha256)
	const signedAttrs = signerInfo.find(
		node => node.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && node.type === 0
	)!
	const digest = attributeValue(signedAttrs, forge.pki.oids.messageDigest as string)!
	expect(Buffer.from(digest.value as string, "binary")).toEqual(
		createHash("sha256").update(content).digest()
	)
	const signature = signerInfo.find(
		node =>
			node.tagClass === forge.asn1.Class.UNIVERSAL && node.type === forge.asn1.Type.OCTETSTRING
	)!
	const signedSet = derOf(signedAttrs)
	signedSet[0] = 0x31
	expect(
		cryptoVerify(
			"sha256",
			signedSet,
			createPublicKey(certificatePem),
			Buffer.from(signature.value as string, "binary")
		)
	).toBe(true)
}

/** The openssl CLI, when this machine has one (CI images and most Unix shells do). */
function opensslAvailable(): boolean {
	try {
		execFileSync("openssl", ["version"], { stdio: "pipe" })
		return true
	} catch {
		return false
	}
}

function cmsVerify(content: Buffer, cms: Buffer, certificatePem: string): void {
	nodeCmsVerify(content, cms, certificatePem)
	if (opensslAvailable()) opensslCmsVerify(content, cms)
}

function opensslCmsVerify(content: Buffer, cms: Buffer): void {
	const directory = mkdtempSync(join(tmpdir(), "qua-455-"))
	try {
		writeFileSync(join(directory, "content.bin"), content)
		writeFileSync(join(directory, "signature.p7s"), cms)
		execFileSync(
			"openssl",
			[
				"cms",
				"-verify",
				"-binary",
				"-inform",
				"DER",
				"-in",
				"signature.p7s",
				"-content",
				"content.bin",
				"-noverify",
			],
			{ cwd: directory, stdio: "pipe" }
		)
	} finally {
		rmSync(directory, { recursive: true, force: true })
	}
}

describe("ESS signing-certificate-v2", () => {
	it("binds the signer certificate in a CAdES signature", async () => {
		const signingKey = await keystoreSigningKey(new SessionKeystoreSource(p12, PASSWORD))
		const data = new Uint8Array(Buffer.from("ess-cades"))
		const signed = await signCades({ data, signingKey })

		expectSigningCertificateV2(signed.signature, signingKey.certificatePem, "cades")
		expect(verifyCades({ data, signature: signed.signature }).signingTime).toBeInstanceOf(Date)
		expect(cmsCertificateSerials(signed.signature)).toEqual([
			forge.pki.certificateFromPem(signingKey.certificatePem).serialNumber.toLowerCase(),
			...signingKey.chainPem.map(pem =>
				forge.pki.certificateFromPem(pem).serialNumber.toLowerCase()
			),
		])
		cmsVerify(Buffer.from(data), Buffer.from(signed.signature), signingKey.certificatePem)
		expect(() =>
			nodeCmsVerify(Buffer.from("tampered"), Buffer.from(signed.signature), signingKey.certificatePem)
		).toThrow()
	})

	it("binds the signer certificate in a PAdES signature without CMS signing-time", async () => {
		const signingKey = await keystoreSigningKey(new SessionKeystoreSource(p12, PASSWORD))
		const certificate = summarizeCertificate(
			forge.pki.certificateFromPem(signingKey.certificatePem)
		)
		const signed = await signPdfPades({ pdf, signingKey, certificate })
		const cms = pdfCms(signed.bytes, signed.byteRange)
		const covered = Buffer.concat([
			Buffer.from(
				signed.bytes.subarray(signed.byteRange[0], signed.byteRange[0]! + signed.byteRange[1]!)
			),
			Buffer.from(
				signed.bytes.subarray(signed.byteRange[2], signed.byteRange[2]! + signed.byteRange[3]!)
			),
		])

		expectSigningCertificateV2(cms, signingKey.certificatePem, "pades")
		cmsVerify(covered, cms, signingKey.certificatePem)
		const verdict = verifyPadesSignatures(signed.bytes, {
			anchors: TrustAnchorStore.empty(),
		}).signatures[0]
		expect(verdict).toMatchObject({ signatureIntact: true, signingTimeSource: "PDF_M" })
		expect(utcSeconds(pdfDate(signed.bytes, signed.byteRange))).toBe(utcSeconds(signed.signingTime))
		expect(utcSeconds(verdict!.signingTime!)).toBe(utcSeconds(signed.signingTime))
	})

	it("reads a legacy CMS signing-time, UTCTime and GeneralizedTime, ahead of /M", async () => {
		const signingKey = await keystoreSigningKey(new SessionKeystoreSource(p12, PASSWORD))
		const utc = await detachedCms(
			Buffer.from("legacy-utc"),
			signingKey,
			new Date("2026-06-01T00:00:00Z"),
			"cades"
		)
		const general = await detachedCms(
			Buffer.from("legacy-general"),
			signingKey,
			new Date("2060-01-01T00:00:00Z"),
			"cades"
		)
		const utcPdf = pdfAroundCms(utc, "D:19990101000000Z")
		const generalPdf = pdfAroundCms(general, "D:19990101000000Z")
		expect(
			verifyPadesSignatures(utcPdf, { anchors: TrustAnchorStore.empty() }).signatures[0]
		).toMatchObject({
			signingTimeSource: "CMS_ATTRIBUTE",
			signingTime: new Date("2026-06-01T00:00:00.000Z"),
		})
		expect(
			verifyPadesSignatures(generalPdf, { anchors: TrustAnchorStore.empty() }).signatures[0]
		).toMatchObject({
			signingTimeSource: "CMS_ATTRIBUTE",
			signingTime: new Date("2060-01-01T00:00:00.000Z"),
		})
	})

	it("puts the signer certificate ahead of chainPem even when the PKCS#12 lists the CA first", async () => {
		const now = Date.now()
		const caKeys = forge.pki.rsa.generateKeyPair(2048)
		const ca = forge.pki.createCertificate()
		ca.publicKey = caKeys.publicKey
		ca.serialNumber = "aa"
		ca.validity.notBefore = new Date(now - 86_400_000)
		ca.validity.notAfter = new Date(now + 10 * 86_400_000)
		const caName = [
			{ shortName: "CN", value: "Bag Order CA" },
			{ shortName: "C", value: "PH" },
		]
		ca.setSubject(caName)
		ca.setIssuer(caName)
		ca.setExtensions([{ name: "basicConstraints", cA: true }])
		ca.sign(caKeys.privateKey, forge.md.sha256.create())

		const leafKeys = forge.pki.rsa.generateKeyPair(2048)
		const leaf = forge.pki.createCertificate()
		leaf.publicKey = leafKeys.publicKey
		leaf.serialNumber = "bb"
		leaf.validity.notBefore = new Date(now - 3600_000)
		leaf.validity.notAfter = new Date(now + 10 * 86_400_000)
		leaf.setSubject([
			{ shortName: "CN", value: "Bag Order Leaf" },
			{ shortName: "C", value: "PH" },
		])
		leaf.setIssuer(caName)
		leaf.setExtensions([{ name: "keyUsage", digitalSignature: true }])
		leaf.sign(caKeys.privateKey, forge.md.sha256.create())

		const packed = forge.pkcs12.toPkcs12Asn1(leafKeys.privateKey, [ca, leaf], PASSWORD, {
			algorithm: "3des",
		})
		const p12Bytes = new Uint8Array(Buffer.from(forge.asn1.toDer(packed).getBytes(), "binary"))
		const signingKey = await keystoreSigningKey(new SessionKeystoreSource(p12Bytes, PASSWORD))
		const signed = await detachedCms(Buffer.from("bag-order"), signingKey)

		expect(cmsCertificateSerials(signed)).toEqual(["bb", "aa"])
		expect(signingKey.chainPem).toHaveLength(1)
		expect(forge.pki.certificateFromPem(signingKey.chainPem[0]!).serialNumber.toLowerCase()).toBe(
			"aa"
		)
	})

	it("encodes signingTime as UTCTime inside 1950–2049 and GeneralizedTime outside it", async () => {
		const signingKey = await keystoreSigningKey(new SessionKeystoreSource(p12, PASSWORD))
		const timeTag = async (when: Date) => {
			const cms = await detachedCms(Buffer.from("time"), signingKey, when)
			return attributeValue(signedAttributesOf(cms), forge.pki.oids.signingTime as string)!.type
		}
		expect(await timeTag(new Date("2026-06-01T00:00:00Z"))).toBe(forge.asn1.Type.UTCTIME)
		expect(await timeTag(new Date("1940-01-01T00:00:00Z"))).toBe(forge.asn1.Type.GENERALIZEDTIME)
		expect(await timeTag(new Date("2060-01-01T00:00:00Z"))).toBe(forge.asn1.Type.GENERALIZEDTIME)
	})

	it("refuses a signed-attribute digest that is not the digest of the stored attributes", () => {
		const attribute = forge.asn1.create(
			forge.asn1.Class.UNIVERSAL,
			forge.asn1.Type.SEQUENCE,
			true,
			[]
		)
		const signedAttrs = forge.asn1.create(forge.asn1.Class.CONTEXT_SPECIFIC, 0, true, [attribute])
		expect(() => assertCmsAttributeDigest(new Uint8Array(32), signedAttrs)).toThrow(
			CertificateError
		)
		try {
			assertCmsAttributeDigest(new Uint8Array(32), signedAttrs)
		} catch (error) {
			expect(error).toMatchObject({ code: "MALFORMED" })
		}
	})
})
