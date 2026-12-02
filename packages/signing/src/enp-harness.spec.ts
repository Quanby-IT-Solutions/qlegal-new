/**
 * CI harness: an ENP certificate from the in-house CA signs PAdES-B-B and
 * verifies as trusted. Throwaway keys live in a temp directory and are
 * deleted when the file finishes. No network and no committed anchors.
 */

import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import forge from "node-forge"
import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { signingPackageRoot } from "./anchor-bundle.js"
import {
	assertUsableForSigning,
	initQuanbyCa,
	issueEnpCertificate,
	keystoreSigningKey,
	SessionKeystoreSource,
	signPdfPades,
	TrustAnchorStore,
	verifyPadesSignatures,
	withKeystore,
} from "./index.js"

const PASSPHRASE = "harness-enp-pass"
const CA_PASSPHRASE = "harness-ca-pass"
const CRL = "http://127.0.0.1/crl/enp-harness.crl"
const UNTRUSTED = "This certificate does not chain to a trusted certificate authority."

const root = mkdtempSync(join(tmpdir(), "qsign-enp-harness-"))
const otherRoot = mkdtempSync(join(tmpdir(), "qsign-enp-harness-other-"))
const now = new Date()
const validUntil = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000)

let anchors = TrustAnchorStore.empty()
let enpP12 = new Uint8Array()
let otherP12 = new Uint8Array()
let pdf = new Uint8Array()

beforeAll(async () => {
	const trusted = mintCa(root)
	anchors = TrustAnchorStore.fromPem([
		readFileSync(join(trusted.caDir, "root.pem"), "utf8"),
		readFileSync(join(trusted.caDir, "issuing.pem"), "utf8"),
	])
	enpP12 = readFileSync(issueEnp(trusted, "Ada Notary", now, validUntil))
	const untrusted = mintCa(otherRoot)
	otherP12 = readFileSync(issueEnp(untrusted, "Other Notary", now, validUntil))
	pdf = await samplePdf()
})

afterAll(() => {
	rmSync(root, { recursive: true, force: true })
	rmSync(otherRoot, { recursive: true, force: true })
	const manifest = JSON.parse(
		readFileSync(
			join(signingPackageRoot(), "anchors", "quanby-signing-ca", "manifest.json"),
			"utf8"
		)
	) as { certificates: unknown[] }
	expect(manifest.certificates).toEqual([])
})

describe("in-house ENP harness", () => {
	it("signs a notarial PDF at PAdES-B-B and verifies integrity and trust", async () => {
		const source = new SessionKeystoreSource(enpP12, PASSPHRASE)
		const signingKey = await keystoreSigningKey(source)
		const certificate = await withKeystore(enpP12, PASSPHRASE, keystore => {
			expect(assertUsableForSigning(keystore, { anchors, now }).chainTrusted).toBe(true)
			return keystore.summary
		})

		const signed = await signPdfPades({
			pdf,
			signingKey,
			certificate,
			reason: "Notarial act",
		})
		const text = Buffer.from(signed.bytes).toString("latin1")
		expect(text).toContain("ETSI.CAdES.detached")
		const verdict = verifyPadesSignatures(signed.bytes, { anchors })
		expect(verdict.signatures).toHaveLength(1)
		expect(verdict.signatures[0]?.signatureIntact).toBe(true)
		expect(verdict.signatures[0]?.coversWholeDocument).toBe(true)
		expect(verdict.signatures[0]?.chainTrusted).toBe(true)
		expect(verdict.signatures[0]?.hasTimestamp).toBe(false)
	})

	it("refuses an ENP from another CA and a self-signed keystore the same way", async () => {
		await expectRefused(otherP12, UNTRUSTED)
		await expectRefused(selfSignedP12(), UNTRUSTED)
	})

	// Issues three certificates. The 5s default is enough alone, and not when
	// the notarial renderer suite runs in the same turbo wave.
	it("refuses an expired certificate, one that is not yet valid, and one that cannot sign", async () => {
		const trusted = { keyDir: join(root, "keys"), caDir: join(root, "ca") }
		const expired = readFileSync(
			issueEnp(
				trusted,
				"Expired Notary",
				new Date("2020-01-01T00:00:00.000Z"),
				new Date("2021-01-01T00:00:00.000Z"),
				join(root, "expired.p12")
			)
		)
		const future = readFileSync(
			issueEnp(
				trusted,
				"Future Notary",
				new Date("2030-01-01T00:00:00.000Z"),
				new Date("2031-01-01T00:00:00.000Z"),
				join(root, "future.p12")
			)
		)
		await expectRefused(expired, /expired/)
		await expectRefused(future, /not valid until/)
		await expectRefused(
			leafWithoutSignatureUse(trusted),
			/key usage does not permit digital signatures/
		)
	}, 20_000)
})

async function expectRefused(p12: Uint8Array, message: string | RegExp) {
	await withKeystore(p12, PASSPHRASE, keystore => {
		expect(() => assertUsableForSigning(keystore, { anchors, now: new Date() })).toThrow(message)
	})
}

function mintCa(dir: string) {
	const keyDir = join(dir, "keys")
	const caDir = join(dir, "ca")
	initQuanbyCa({
		keyDir,
		outDir: caDir,
		passphrase: CA_PASSPHRASE,
		crlUrl: CRL,
		now,
	})
	return { keyDir, caDir }
}

function issueEnp(
	ca: { keyDir: string; caDir: string },
	name: string,
	issuedAt: Date,
	until: Date,
	outPath = join(ca.caDir, `${name.replace(/\s+/g, "-").toLowerCase()}.p12`)
) {
	// The .p12 must sit outside the repository. `caDir` is under tmpdir.
	return issueEnpCertificate({
		caDir: ca.caDir,
		keyDir: ca.keyDir,
		keyPassphrase: CA_PASSPHRASE,
		p12Passphrase: PASSPHRASE,
		outPath,
		name,
		rollNumber: "29395",
		email: "ada@test.local",
		validUntil: until,
		now: issuedAt,
	}).outPath
}

function selfSignedP12(): Uint8Array {
	const keys = forge.pki.rsa.generateKeyPair(2048)
	const certificate = forge.pki.createCertificate()
	certificate.publicKey = keys.publicKey
	certificate.serialNumber = "01"
	certificate.validity.notBefore = new Date(now.getTime() - 60_000)
	certificate.validity.notAfter = validUntil
	const subject = [{ shortName: "CN", value: "Self Signed" }]
	certificate.setSubject(subject)
	certificate.setIssuer(subject)
	certificate.setExtensions([
		{ name: "basicConstraints", cA: false },
		{ name: "keyUsage", critical: true, digitalSignature: true, nonRepudiation: true },
	])
	certificate.sign(keys.privateKey, forge.md.sha256.create())
	return pkcs12(keys.privateKey, [certificate])
}

/** A leaf the throwaway issuing CA signs, with no signature key usage. */
function leafWithoutSignatureUse(ca: { keyDir: string; caDir: string }): Uint8Array {
	const issuingPem = readFileSync(join(ca.caDir, "issuing.pem"), "utf8")
	const issuing = forge.pki.certificateFromPem(issuingPem)
	const issuingKey = forge.pki.decryptRsaPrivateKey(
		readFileSync(join(ca.keyDir, "issuing.key.pem"), "utf8"),
		CA_PASSPHRASE
	)
	if (!issuingKey) throw new Error("issuing key")
	const keys = forge.pki.rsa.generateKeyPair(2048)
	const certificate = forge.pki.createCertificate()
	certificate.publicKey = keys.publicKey
	certificate.serialNumber = "02"
	certificate.validity.notBefore = new Date(now.getTime() - 60_000)
	certificate.validity.notAfter = validUntil
	certificate.setSubject([
		{ name: "commonName", value: "No Signature Use" },
		{ name: "organizationName", value: "Quanby Solutions, Inc." },
		{ name: "countryName", value: "PH" },
	])
	certificate.setIssuer(issuing.subject.attributes)
	certificate.setExtensions([
		{ name: "basicConstraints", cA: false },
		{ name: "keyUsage", critical: true, keyEncipherment: true },
	])
	certificate.sign(issuingKey, forge.md.sha256.create())
	return pkcs12(keys.privateKey, [certificate, issuing])
}

function pkcs12(key: forge.pki.rsa.PrivateKey, certs: forge.pki.Certificate[]): Uint8Array {
	const der = forge.asn1
		.toDer(forge.pkcs12.toPkcs12Asn1(key, certs, PASSPHRASE, { algorithm: "aes256" }))
		.getBytes()
	return new Uint8Array(Buffer.from(der, "binary"))
}

async function samplePdf() {
	const document = await PDFDocument.create()
	const font = await document.embedFont(StandardFonts.Helvetica)
	const page = document.addPage([595.28, 841.89])
	page.drawText("Notarial act", { x: 50, y: 700, size: 12, font, color: rgb(0, 0, 0) })
	return Uint8Array.from(await document.save())
}
