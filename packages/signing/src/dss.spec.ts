/**
 * The Document Security Store, and the property that matters most: adding one
 * must not invalidate the signature it describes.
 *
 * Every case here signs a real PDF, embeds real DER, and then re-verifies the
 * signature the way a reader would. A DSS writer that silently broke signatures
 * would otherwise look like a success.
 */

import forge from "node-forge"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { beforeAll, describe, expect, it } from "vitest"

import { addDocumentSecurityStore, certificatePemToDer, isDssOnlyUpdate } from "./dss.js"
import { parseP12 } from "./parse-p12.js"
import { signPdfPades } from "./sign-pades.js"
import { TrustAnchorStore } from "./trust-anchors.js"
import { verifyPadesSignatures } from "./verify-pades.js"

const PASSWORD = "dss-fixture-1"

let p12: Uint8Array
let caPem: string
let leafPem: string
let signedPdf: Uint8Array
let signedThrough: number

beforeAll(async () => {
	const now = Date.now()
	const caKeys = forge.pki.rsa.generateKeyPair(2048)
	const ca = forge.pki.createCertificate()
	ca.publicKey = caKeys.publicKey
	ca.serialNumber = "01"
	ca.validity.notBefore = new Date(now - 86_400_000)
	ca.validity.notAfter = new Date(now + 10 * 86_400_000)
	const caName = [{ shortName: "CN", value: "DSS Fixture CA" }]
	ca.setSubject(caName)
	ca.setIssuer(caName)
	ca.setExtensions([{ name: "basicConstraints", cA: true }])
	ca.sign(caKeys.privateKey, forge.md.sha256.create())

	const leafKeys = forge.pki.rsa.generateKeyPair(2048)
	const leaf = forge.pki.createCertificate()
	leaf.publicKey = leafKeys.publicKey
	leaf.serialNumber = "0ee1"
	leaf.validity.notBefore = new Date(now - 3600_000)
	leaf.validity.notAfter = new Date(now + 10 * 86_400_000)
	leaf.setSubject([{ shortName: "CN", value: "Archived Signer" }])
	leaf.setIssuer(caName)
	leaf.setExtensions([
		{ name: "basicConstraints", cA: false },
		{ name: "keyUsage", critical: true, digitalSignature: true },
	])
	leaf.sign(caKeys.privateKey, forge.md.sha256.create())

	caPem = forge.pki.certificateToPem(ca)
	leafPem = forge.pki.certificateToPem(leaf)
	p12 = new Uint8Array(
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
		.drawText("Archived agreement", { x: 50, y: 700, size: 12, font })

	const signed = await signPdfPades({
		pdf: await document.save(),
		p12,
		passphrase: PASSWORD,
		certificate: parseP12(p12, PASSWORD).summary,
	})
	signedPdf = signed.bytes
	signedThrough = signed.byteRange[2]! + signed.byteRange[3]!
})

/** The validation material a real B-LT augmentation would embed. */
function material() {
	return {
		certificates: [certificatePemToDer(leafPem), certificatePemToDer(caPem)],
		ocspResponses: [new Uint8Array(Buffer.from("fixture-ocsp-response"))],
		crls: [],
	}
}

describe("addDocumentSecurityStore", () => {
	it("leaves the signed revision byte-for-byte intact", () => {
		// The one property everything else depends on: the bytes the signature
		// covers must not move or change.
		const out = addDocumentSecurityStore(signedPdf, material())

		expect(out.byteLength).toBeGreaterThan(signedPdf.byteLength)
		expect(Buffer.from(out.subarray(0, signedPdf.byteLength))).toEqual(Buffer.from(signedPdf))
	})

	it("keeps the signature verifiable afterwards", () => {
		const out = addDocumentSecurityStore(signedPdf, material())
		const result = verifyPadesSignatures(out, { anchors: TrustAnchorStore.fromPem([caPem]) })

		const [verdict] = result.signatures
		expect(verdict!.signatureIntact).toBe(true)
		expect(verdict!.chainTrusted).toBe(true)
		// It now covers an earlier revision, which is TRUE and expected: the DSS
		// was appended after signing. `isDssOnlyUpdate` is what turns that into a
		// statement a reader can act on.
		expect(verdict!.coversWholeDocument).toBe(false)
	})

	it("leaves the document loadable by a PDF reader", async () => {
		// A malformed xref would make the file open-but-broken, which no
		// signature check would catch.
		const out = addDocumentSecurityStore(signedPdf, material())

		await expect(PDFDocument.load(out, { throwOnInvalidObject: false })).resolves.toBeDefined()
	})

	it("writes the certificates and OCSP responses into the store", () => {
		const out = addDocumentSecurityStore(signedPdf, material())
		const text = Buffer.from(out).toString("latin1")

		expect(text).toContain("/Certs")
		expect(text).toContain("/OCSPs")
		expect(text).toContain("/DSS")
		// The OCSP bytes are embedded verbatim, not summarised.
		expect(text).toContain("fixture-ocsp-response")
	})

	it("omits an array it has no material for", () => {
		// An empty /CRLs array would claim the authority publishes a CRL and that
		// we checked it.
		const out = addDocumentSecurityStore(signedPdf, material())

		expect(Buffer.from(out).toString("latin1")).not.toContain("/CRLs")
	})

	it("refuses when there is nothing to embed", () => {
		expect(() =>
			addDocumentSecurityStore(signedPdf, { certificates: [], ocspResponses: [], crls: [] })
		).toThrow(/no validation material/i)
	})

	it("chains its cross-reference section back to the previous one", () => {
		// Without /Prev a reader sees only the appended objects and the document
		// loses every object it already had.
		const out = addDocumentSecurityStore(signedPdf, material())
		const text = Buffer.from(out).toString("latin1")

		expect(text).toMatch(/\/Prev\s+\d+/)
		expect(text.lastIndexOf("startxref")).toBeGreaterThan(signedPdf.byteLength)
	})

	it("can be applied twice without losing the first store", async () => {
		// B-LTA adds a second update on top of B-LT; the second must not orphan
		// the first.
		const once = addDocumentSecurityStore(signedPdf, material())
		const twice = addDocumentSecurityStore(once, material())

		expect(Buffer.from(twice.subarray(0, once.byteLength))).toEqual(Buffer.from(once))
		await expect(PDFDocument.load(twice, { throwOnInvalidObject: false })).resolves.toBeDefined()
	})
})

describe("isDssOnlyUpdate", () => {
	it("recognises an update that added nothing but validation material", () => {
		const out = addDocumentSecurityStore(signedPdf, material())

		expect(isDssOnlyUpdate(out, signedThrough)).toBe(true)
	})

	it("treats a document with no trailing update as unchanged", () => {
		expect(isDssOnlyUpdate(signedPdf, signedThrough)).toBe(true)
	})

	it("reports a content change as a content change", async () => {
		// The safe way for this to be wrong is to say "changed" when it is not,
		// so anything it does not recognise reads as a content change.
		const out = addDocumentSecurityStore(signedPdf, material())
		const tampered = Buffer.concat([
			Buffer.from(out),
			Buffer.from("\n99 0 obj\n<< /Type /Page >>\nendobj\n", "latin1"),
		])

		expect(isDssOnlyUpdate(tampered, signedThrough)).toBe(false)
	})
})
