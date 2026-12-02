/**
 * PAdES-B-B: sign a PDF, then verify it the way a reader would.
 *
 * The round trip is the point. A test that only asserted "a signature
 * dictionary exists" would pass for a signature that verifies against nothing,
 * which is exactly the failure mode that matters: a document that *looks*
 * signed. So every case here signs real bytes and then checks the CMS against
 * the byte range it claims to cover.
 */

import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import forge from "node-forge"
import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { beforeAll, describe, expect, it } from "vitest"

import { parseP12 } from "./parse-p12.js"
import { PDF_UNUSUAL_STRUCTURE_MESSAGE, PdfSanitizeError } from "./pdf-sanitize.js"
import { signPdfPades } from "./sign-pades.js"
import { TrustAnchorStore } from "./trust-anchors.js"
import { verifyPadesSignatures } from "./verify-pades.js"

const PASSWORD = "fixture-pass-1"

let p12: Uint8Array
let caPem: string
let pdf: Uint8Array

/** A real, parseable PDF — the signer appends an incremental update to it. */
async function samplePdf(body = "Agreement"): Promise<Uint8Array> {
	const document = await PDFDocument.create()
	const font = await document.embedFont(StandardFonts.Helvetica)
	const page = document.addPage([595.28, 841.89])
	page.drawText(body, { x: 50, y: 700, size: 12, font, color: rgb(0, 0, 0) })
	return document.save()
}

function buildKeystore(): { p12: Uint8Array; caPem: string } {
	const now = Date.now()
	const caKeys = forge.pki.rsa.generateKeyPair(2048)
	const ca = forge.pki.createCertificate()
	ca.publicKey = caKeys.publicKey
	ca.serialNumber = "01"
	ca.validity.notBefore = new Date(now - 86_400_000)
	ca.validity.notAfter = new Date(now + 10 * 86_400_000)
	const caName = [
		{ shortName: "CN", value: "Fixture Signing CA" },
		{ shortName: "C", value: "PH" },
	]
	ca.setSubject(caName)
	ca.setIssuer(caName)
	ca.setExtensions([{ name: "basicConstraints", cA: true }])
	ca.sign(caKeys.privateKey, forge.md.sha256.create())

	const leafKeys = forge.pki.rsa.generateKeyPair(2048)
	const leaf = forge.pki.createCertificate()
	leaf.publicKey = leafKeys.publicKey
	leaf.serialNumber = "0a1b2c"
	leaf.validity.notBefore = new Date(now - 3600_000)
	leaf.validity.notAfter = new Date(now + 10 * 86_400_000)
	leaf.setSubject([
		{ shortName: "CN", value: "Juan Dela Cruz" },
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

beforeAll(async () => {
	const keystore = buildKeystore()
	p12 = keystore.p12
	caPem = keystore.caPem
	pdf = await samplePdf()
})

describe("signPdfPades", () => {
	it("produces a signature a verifier accepts over the whole document", async () => {
		const certificate = parseP12(p12, PASSWORD).summary
		const signed = await signPdfPades({ pdf, p12, passphrase: PASSWORD, certificate })

		const result = verifyPadesSignatures(signed.bytes, {
			anchors: TrustAnchorStore.fromPem([caPem]),
		})

		expect(result.hasSignatures).toBe(true)
		expect(result.signatures).toHaveLength(1)

		const [verdict] = result.signatures
		expect(verdict!.signatureIntact).toBe(true)
		expect(verdict!.coversWholeDocument).toBe(true)
		expect(verdict!.chainTrusted).toBe(true)
		expect(verdict!.certificate?.subjectCommonName).toBe("Juan Dela Cruz")
		expect(verdict!.failureReason).toBeNull()
		// B-B: the signing time is a claim, with no timestamp token yet (SC3).
		expect(verdict!.hasTimestamp).toBe(false)
	})

	it("appends an incremental update, leaving the signed revision intact", async () => {
		// The revision that was signed must survive byte-for-byte, or a second
		// signature would invalidate the first. The baseline is the NORMALISED
		// document (pdf-lib emits xref streams, which the incremental placeholder
		// cannot extend, so the first signature re-saves once) — which is exactly
		// why `normalizedInput` is returned.
		const certificate = parseP12(p12, PASSWORD).summary
		const signed = await signPdfPades({ pdf, p12, passphrase: PASSWORD, certificate })

		expect(signed.bytes.byteLength).toBeGreaterThan(signed.normalizedInput.byteLength)
		expect(Buffer.from(signed.bytes.subarray(0, signed.normalizedInput.byteLength))).toEqual(
			Buffer.from(signed.normalizedInput)
		)
	})

	it("preserves an existing signature when a second signer signs", async () => {
		// The multi-signer invariant: signer two must not break signer one.
		const certificate = parseP12(p12, PASSWORD).summary
		const first = await signPdfPades({ pdf, p12, passphrase: PASSWORD, certificate })

		const second = await signPdfPades({
			pdf: first.bytes,
			p12,
			passphrase: PASSWORD,
			certificate,
			reason: "Countersigned",
		})

		// An already-signed document is never re-serialized.
		expect(Buffer.from(second.normalizedInput)).toEqual(Buffer.from(first.bytes))

		const result = verifyPadesSignatures(second.bytes, {
			anchors: TrustAnchorStore.fromPem([caPem]),
		})
		expect(result.signatures).toHaveLength(2)
		// Both verify; only the newest covers the file as it now stands, which is
		// the correct and honest reading of a two-revision document.
		expect(result.signatures.every(verdict => verdict.signatureIntact)).toBe(true)
		expect(result.signatures.at(-1)!.coversWholeDocument).toBe(true)
	})

	it("records the byte range the signature covers", async () => {
		const certificate = parseP12(p12, PASSWORD).summary
		const signed = await signPdfPades({ pdf, p12, passphrase: PASSWORD, certificate })

		expect(signed.byteRange).toHaveLength(4)
		// The range must reach the end of the file, or the signature covers only
		// part of what the recipient receives.
		expect(signed.byteRange[2]! + signed.byteRange[3]!).toBe(signed.bytes.byteLength)
	})

	it("declares the ETSI PAdES subfilter, not the legacy Adobe one", async () => {
		// This is what makes the result PAdES rather than a plain PDF signature.
		const certificate = parseP12(p12, PASSWORD).summary
		const signed = await signPdfPades({ pdf, p12, passphrase: PASSWORD, certificate })

		const text = Buffer.from(signed.bytes).toString("latin1")
		expect(text).toContain("ETSI.CAdES.detached")
	})

	it("detects tampering after signing", async () => {
		// The failure this whole layer exists to catch: bytes changed after the
		// signature was applied.
		const certificate = parseP12(p12, PASSWORD).summary
		const signed = await signPdfPades({ pdf, p12, passphrase: PASSWORD, certificate })

		const tampered = Buffer.from(signed.bytes)
		// Flip a byte inside the signed range, well before the signature itself.
		tampered[200] = tampered[200]! ^ 0xff

		const result = verifyPadesSignatures(tampered, {
			anchors: TrustAnchorStore.fromPem([caPem]),
		})

		expect(result.signatures[0]!.signatureIntact).toBe(false)
		expect(result.signatures[0]!.failureReason).toMatch(/does not match/i)
	})

	it("reports an untrusted issuer without calling the signature broken", async () => {
		// Two different questions: the cryptography can be perfect while the
		// issuer is unknown to this deployment.
		const certificate = parseP12(p12, PASSWORD).summary
		const signed = await signPdfPades({ pdf, p12, passphrase: PASSWORD, certificate })

		const other = buildKeystore()
		const result = verifyPadesSignatures(signed.bytes, {
			anchors: TrustAnchorStore.fromPem([other.caPem]),
		})

		expect(result.signatures[0]!.signatureIntact).toBe(true)
		expect(result.signatures[0]!.chainTrusted).toBe(false)
	})

	it("rejects a wrong passphrase at signing time", async () => {
		const certificate = parseP12(p12, PASSWORD).summary

		await expect(
			signPdfPades({ pdf, p12, passphrase: "not-the-password", certificate })
		).rejects.toThrow(/password/i)
	})

	it("finds no signature in an unsigned PDF", async () => {
		const result = verifyPadesSignatures(pdf, { anchors: TrustAnchorStore.fromPem([caPem]) })

		expect(result.hasSignatures).toBe(false)
		expect(result.signatures).toEqual([])
	})
})

describe("signPdfPades on PDFs the placeholder's own parser chokes on (QUA-629)", () => {
	const dir = join(dirname(fileURLToPath(import.meta.url)), "__fixtures__", "pdf-structure")
	const fixture = (name: string) => new Uint8Array(readFileSync(join(dir, `${name}.pdf`)))

	async function signAndVerify(input: Uint8Array) {
		const certificate = parseP12(p12, PASSWORD).summary
		const signed = await signPdfPades({ pdf: input, p12, passphrase: PASSWORD, certificate })
		const result = verifyPadesSignatures(signed.bytes, {
			anchors: TrustAnchorStore.fromPem([caPem]),
		})
		expect(result.signatures).toHaveLength(1)
		expect(result.signatures[0]).toMatchObject({
			signatureIntact: true,
			coversWholeDocument: true,
			chainTrusted: true,
			failureReason: null,
		})
		// A valid CMS over a mangled file is not a pass: the signed file must still open with the same
		// pages and metadata, and carry exactly one real /ByteRange.
		const before = await PDFDocument.load(input, { updateMetadata: false })
		const after = await PDFDocument.load(signed.bytes, { updateMetadata: false })
		expect(after.getPageCount()).toBe(before.getPageCount())
		expect(after.getAuthor()).toBe(before.getAuthor())
		expect(after.getCreator()).toBe(before.getCreator())
		expect(after.getCreationDate()?.getTime()).toBe(before.getCreationDate()?.getTime())
		const text = Buffer.from(signed.bytes).toString("latin1")
		expect(text.match(/\/ByteRange/g)).toHaveLength(1)
		return signed
	}

	it("AC1: a classic PDF whose xref offset for the Pages tree points at Info signs and verifies", async () => {
		await signAndVerify(fixture("pages-xref-points-at-info"))
	})

	it("AC1: the same file with a stray /ByteRange in its metadata still signs, not skipped as 'signed'", async () => {
		await signAndVerify(fixture("pages-xref-points-at-info-byterange-text"))
	})

	it("a metadata string that mentions /ByteRange keeps its text when the file is signed", async () => {
		const signed = await signAndVerify(fixture("pages-xref-points-at-info-byterange-text"))
		const reloaded = await PDFDocument.load(signed.bytes, { updateMetadata: false })
		expect(reloaded.getCreator()).toBe("Report mentions /ByteRange")
	})

	it("AC2: a direct /Info dictionary with escaped parentheses signs", async () => {
		await signAndVerify(fixture("direct-info-escaped-parens"))
		await signAndVerify(fixture("indirect-info-escaped-parens"))
		await signAndVerify(fixture("slash-in-creator-before-root"))
	})

	it("AC3: an xref-stream PDF with no trailer keyword signs", async () => {
		await signAndVerify(fixture("pdflib-default-xref-stream"))
	})

	it("a second signer still keeps the first signature on a repaired file", async () => {
		const first = await signAndVerify(fixture("pages-xref-points-at-info"))
		const certificate = parseP12(p12, PASSWORD).summary
		const second = await signPdfPades({
			pdf: first.bytes,
			p12,
			passphrase: PASSWORD,
			certificate,
		})
		const result = verifyPadesSignatures(second.bytes, {
			anchors: TrustAnchorStore.fromPem([caPem]),
		})
		expect(result.signatures.filter(sig => sig.signatureIntact)).toHaveLength(2)
	})

	it("AC5: a PDF that cannot be prepared fails with a user message, never the parser's text", async () => {
		const certificate = parseP12(p12, PASSWORD).summary
		for (const name of ["garbage-trailer-after-eof", "root-value-is-info-keys"]) {
			const error = await signPdfPades({
				pdf: fixture(name),
				p12,
				passphrase: PASSWORD,
				certificate,
			}).then(
				() => null,
				(caught: unknown) => caught
			)
			expect(error).toBeInstanceOf(PdfSanitizeError)
			expect((error as Error).message).not.toMatch(/Failed to locate|Failed to parse|Expected/i)
			expect((error as PdfSanitizeError).code).toBe("MALFORMED")
		}
	})

	it("AC5: an already-signed file the placeholder cannot extend gets the unusual-structure message", async () => {
		const certificate = parseP12(p12, PASSWORD).summary
		const hostile = new Uint8Array(
			Buffer.from(
				"%PDF-1.4\n1 0 obj\n<< /ByteRange [0 1 2 3] >>\nendobj\n/Author (x) /CreationDate"
			)
		)
		const error = await signPdfPades({ pdf: hostile, p12, passphrase: PASSWORD, certificate }).then(
			() => null,
			(caught: unknown) => caught
		)
		expect(error).toBeInstanceOf(PdfSanitizeError)
		expect((error as Error).message).toBe(PDF_UNUSUAL_STRUCTURE_MESSAGE)
	})
})
