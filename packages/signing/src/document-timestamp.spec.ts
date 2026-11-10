/**
 * The PAdES-B-LTA document timestamp.
 *
 * The property everything hangs on: appending it must leave the signer's
 * signature verifiable, and the timestamp's own ByteRange must cover the whole
 * file. Both are checked by re-reading the result, not by trusting the writer.
 */

import { createHash } from "node:crypto"
import forge from "node-forge"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { beforeAll, describe, expect, it } from "vitest"

import { addDocumentTimestamp } from "./document-timestamp.js"
import { addDocumentSecurityStore, certificatePemToDer } from "./dss.js"
import { parseP12 } from "./parse-p12.js"
import { signPdfPades } from "./sign-pades.js"
import { type TimestampAuthority, type TimestampToken } from "./timestamp.js"
import { TrustAnchorStore } from "./trust-anchors.js"
import { verifyPadesSignatures } from "./verify-pades.js"

const PASSWORD = "lta-fixture-1"

let caPem: string
let leafPem: string
let ltPdf: Uint8Array

/** A TSA that records the digest it was asked about. */
function fixtureAuthority(options: { oversized?: boolean } = {}): TimestampAuthority & {
	lastDigest: Uint8Array | null
} {
	const state: { lastDigest: Uint8Array | null } = { lastDigest: null }
	return {
		get lastDigest() {
			return state.lastDigest
		},
		async stamp(digest: Uint8Array): Promise<TimestampToken> {
			state.lastDigest = digest
			return {
				der: options.oversized
					? new Uint8Array(20_000)
					: new Uint8Array(Buffer.from("fixture-document-timestamp-token")),
				genTime: new Date("2026-07-01T09:00:00Z"),
			}
		},
	}
}

beforeAll(async () => {
	const now = Date.now()
	const caKeys = forge.pki.rsa.generateKeyPair(2048)
	const ca = forge.pki.createCertificate()
	ca.publicKey = caKeys.publicKey
	ca.serialNumber = "01"
	ca.validity.notBefore = new Date(now - 86_400_000)
	ca.validity.notAfter = new Date(now + 10 * 86_400_000)
	const caName = [{ shortName: "CN", value: "LTA Fixture CA" }]
	ca.setSubject(caName)
	ca.setIssuer(caName)
	ca.setExtensions([{ name: "basicConstraints", cA: true }])
	ca.sign(caKeys.privateKey, forge.md.sha256.create())

	const leafKeys = forge.pki.rsa.generateKeyPair(2048)
	const leaf = forge.pki.createCertificate()
	leaf.publicKey = leafKeys.publicKey
	leaf.serialNumber = "0ff1"
	leaf.validity.notBefore = new Date(now - 3600_000)
	leaf.validity.notAfter = new Date(now + 10 * 86_400_000)
	leaf.setSubject([{ shortName: "CN", value: "Long Term Signer" }])
	leaf.setIssuer(caName)
	leaf.setExtensions([
		{ name: "basicConstraints", cA: false },
		{ name: "keyUsage", critical: true, digitalSignature: true },
	])
	leaf.sign(caKeys.privateKey, forge.md.sha256.create())

	caPem = forge.pki.certificateToPem(ca)
	leafPem = forge.pki.certificateToPem(leaf)
	const p12 = new Uint8Array(
		Buffer.from(
			forge.asn1
				.toDer(
					forge.pkcs12.toPkcs12Asn1(leafKeys.privateKey, [leaf], PASSWORD, { algorithm: "3des" })
				)
				.getBytes(),
			"binary"
		)
	)

	const document = await PDFDocument.create()
	const font = await document.embedFont(StandardFonts.Helvetica)
	document
		.addPage([595.28, 841.89])
		.drawText("Archival agreement", { x: 50, y: 700, size: 12, font })

	const signed = await signPdfPades({
		pdf: await document.save(),
		p12,
		passphrase: PASSWORD,
		certificate: parseP12(p12, PASSWORD).summary,
	})

	// B-LT is the starting point: a document timestamp exists to prove the DSS
	// was already in place.
	ltPdf = addDocumentSecurityStore(signed.bytes, {
		certificates: [certificatePemToDer(leafPem), certificatePemToDer(caPem)],
		ocspResponses: [new Uint8Array(Buffer.from("fixture-ocsp"))],
		crls: [],
	})
})

describe("addDocumentTimestamp", () => {
	it("appends the timestamp without disturbing the signed revision", async () => {
		const out = await addDocumentTimestamp(ltPdf, fixtureAuthority())

		expect(out.bytes.byteLength).toBeGreaterThan(ltPdf.byteLength)
		expect(Buffer.from(out.bytes.subarray(0, ltPdf.byteLength))).toEqual(Buffer.from(ltPdf))
		expect(out.genTime?.toISOString()).toBe("2026-07-01T09:00:00.000Z")
	})

	it("leaves the signer's signature verifiable", async () => {
		// The point of the whole exercise: archiving must not break the thing it
		// is archiving.
		const out = await addDocumentTimestamp(ltPdf, fixtureAuthority())
		const result = verifyPadesSignatures(out.bytes, {
			anchors: TrustAnchorStore.fromPem([caPem]),
		})

		const signer = result.signatures[0]!
		expect(signer.signatureIntact).toBe(true)
		expect(signer.chainTrusted).toBe(true)
	})

	it("declares itself a DocTimeStamp with the RFC 3161 subfilter", async () => {
		// These two markers are what tell a reader this is an archival timestamp
		// rather than a second person signing.
		const out = await addDocumentTimestamp(ltPdf, fixtureAuthority())
		const text = Buffer.from(out.bytes).toString("latin1")

		expect(text).toContain("/Type /DocTimeStamp")
		expect(text).toContain("/SubFilter /ETSI.RFC3161")
	})

	it("covers the whole file apart from its own /Contents gap", async () => {
		// A document timestamp that covered only part of the file would prove
		// nothing about the rest of it.
		const out = await addDocumentTimestamp(ltPdf, fixtureAuthority())
		const text = Buffer.from(out.bytes).toString("latin1")

		const ranges = [...text.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g)]
		const last = ranges[ranges.length - 1]!
		const [, a, b, c, d] = last.map(Number) as [number, number, number, number, number]

		expect(a).toBe(0)
		expect(c + d).toBe(out.bytes.byteLength)
		// The gap between the two halves is exactly the reserved /Contents.
		expect(c).toBeGreaterThan(a + b)
	})

	it("timestamps the bytes it actually covers", async () => {
		// Timestamping anything else yields a token that validates against
		// nothing, and the file would not say so.
		const tsa = fixtureAuthority()
		const out = await addDocumentTimestamp(ltPdf, tsa)

		const text = Buffer.from(out.bytes).toString("latin1")
		const ranges = [...text.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g)]
		const [, a, b, c, d] = ranges[ranges.length - 1]!.map(Number) as [
			number,
			number,
			number,
			number,
			number,
		]

		const buffer = Buffer.from(out.bytes)
		const covered = Buffer.concat([buffer.subarray(a, a + b), buffer.subarray(c, c + d)])
		const expected = createHash("sha256").update(covered).digest()

		expect(Buffer.from(tsa.lastDigest!).equals(expected)).toBe(true)
	})

	it("registers the timestamp as a form field", async () => {
		// Without the AcroForm entry a conformant reader does not list the
		// timestamp at all.
		const out = await addDocumentTimestamp(ltPdf, fixtureAuthority())
		const text = Buffer.from(out.bytes).toString("latin1")

		const tail = text.slice(ltPdf.byteLength)
		expect(tail).toContain("/AcroForm")
		// The field NAME is a PDF string, not a name object — `(DocumentTimestamp)`
		// rather than `/DocumentTimestamp`.
		expect(tail).toContain("/T (DocumentTimestamp)")
		// And it is registered alongside the signature field already on the form,
		// not in place of it.
		expect(tail).toMatch(/\/Fields\s*\[[^\]]*0 R[^\]]*0 R\s*\]/)
	})

	it("stays loadable by a PDF reader", async () => {
		const out = await addDocumentTimestamp(ltPdf, fixtureAuthority())

		await expect(
			PDFDocument.load(out.bytes, { throwOnInvalidObject: false })
		).resolves.toBeDefined()
	})

	it("refuses a token larger than the reserved space rather than truncating", async () => {
		// A truncated token is a corrupt token that still looks present.
		await expect(
			addDocumentTimestamp(ltPdf, fixtureAuthority({ oversized: true }))
		).rejects.toThrow(/larger than the space reserved/i)
	})
})
