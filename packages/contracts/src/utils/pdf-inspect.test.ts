import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import {
	bytesLookLikePdf,
	bytesLookLikeZip,
	declaresZip,
	detectSignatureProvider,
	inspectPriorPdfSignatures,
	parsePdfDate,
	pdfEncryptionState,
	pdfHasSignature,
	pdfIsEncrypted,
	PRESIGNED_PDF_NOTICE,
} from "./pdf-inspect"

const FIXTURES = join(__dirname, "__fixtures__", "presigned-pdf")
const fixture = (name: string) => new Uint8Array(readFileSync(join(FIXTURES, name)))
const ascii = (text: string) => new Uint8Array(Buffer.from(text, "latin1"))

describe("type sniffing", () => {
	it("recognises a PDF by its bytes, whatever the name (extension-less Dropbox download)", () => {
		expect(bytesLookLikePdf(fixture("signed-noext"))).toBe(true)
		expect(bytesLookLikePdf(fixture("signed-approval.pdf"))).toBe(true)
		expect(bytesLookLikePdf(ascii("\n\n%PDF-1.4\n"))).toBe(true)
		expect(bytesLookLikePdf(ascii("not a pdf"))).toBe(false)
	})

	it("recognises a ZIP bundle and never calls it a PDF", () => {
		const zip = fixture("dropbox-signed-bundle.zip")
		expect(bytesLookLikeZip(zip)).toBe(true)
		// The bundle stores Agreement.pdf uncompressed, so `%PDF-` sits in its first 1024 bytes.
		expect(Buffer.from(zip.subarray(0, 1024)).includes("%PDF-")).toBe(true)
		expect(bytesLookLikePdf(zip)).toBe(false)
		expect(declaresZip("Agreement.zip", "")).toBe(true)
		expect(declaresZip("x", "application/x-zip-compressed")).toBe(true)
		expect(declaresZip("Agreement.pdf", "application/pdf")).toBe(false)
	})
})

describe("pdfEncryptionState (parsed trailer, not a text scan)", () => {
	it.each([
		["base.pdf", "not_encrypted"],
		["signed-approval.pdf", "not_encrypted"],
		["signed-certified-nochange.pdf", "not_encrypted"],
		["mentions-encrypt.pdf", "not_encrypted"],
		["xrefstream-base.pdf", "not_encrypted"],
		["docusign-like-xrefstream-signed.pdf", "not_encrypted"],
		["enc-owner-aes256.pdf", "encrypted"],
		["enc-owner-aes128.pdf", "encrypted"],
		["enc-open-password-aes256.pdf", "encrypted"],
		["signed-then-encrypted.pdf", "encrypted"],
		["xrefstream-enc-owner-aes256.pdf", "encrypted"],
		["incremental-over-encrypted.pdf", "encrypted"],
	])("%s is %s", (name, state) => {
		expect(pdfEncryptionState(fixture(name))).toBe(state)
	})

	it("does not flag a page that merely mentions /Encrypt (the old false positive)", () => {
		const bytes = fixture("mentions-encrypt.pdf")
		expect(Buffer.from(bytes).includes("/Encrypt")).toBe(true)
		expect(pdfIsEncrypted(bytes)).toBe(false)
	})

	it("ignores /Encrypt inside a string of a direct /Info in the trailer", () => {
		const pdf = ascii(
			"%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\nxref\n0 2\n0000000000 65535 f \n0000000009 00000 n \ntrailer\n<< /Size 2 /Root 1 0 R /Info << /Title (see /Encrypt here) >> >>\nstartxref\n44\n%%EOF\n"
		)
		expect(pdfEncryptionState(pdf)).toBe("not_encrypted")
	})

	it("finds the trailers when the startxref offset is wrong (repair scan)", () => {
		const good = fixture("enc-owner-aes256.pdf")
		const text = Buffer.from(good)
			.toString("latin1")
			.replace(/startxref\s+\d+/, "startxref\n7")
		expect(pdfEncryptionState(ascii(text))).toBe("encrypted")
	})

	it("is unknown with no trailer at all, and then falls back to the conservative scan", () => {
		expect(pdfEncryptionState(ascii("%PDF-1.7\n/Encrypt 9 0 R\n"))).toBe("unknown")
		expect(pdfIsEncrypted(ascii("%PDF-1.7\n/Encrypt 9 0 R\n"))).toBe(true)
		expect(pdfIsEncrypted(ascii("%PDF-1.7\n"))).toBe(false)
		expect(pdfIsEncrypted(new Uint8Array())).toBe(false)
	})
})

describe("prior signatures", () => {
	it("pdfHasSignature only counts a real /ByteRange", () => {
		expect(pdfHasSignature(fixture("signed-approval.pdf"))).toBe(true)
		expect(pdfHasSignature(fixture("signed-noext"))).toBe(true)
		expect(pdfHasSignature(fixture("base.pdf"))).toBe(false)
		expect(pdfHasSignature(ascii("%PDF-1.4 (/ByteRange [0 /x /x /x])"))).toBe(false)
	})

	it("reads the signer, issuer and time of an approval signature", () => {
		const summary = inspectPriorPdfSignatures(fixture("signed-approval.pdf"))
		expect(summary.signatures).toHaveLength(1)
		expect(summary.certified).toBe(false)
		expect(summary.docMdpPermission).toBeNull()
		const [sig] = summary.signatures
		expect(sig).toMatchObject({
			type: "Sig",
			subFilter: "adbe.pkcs7.detached",
			signerName: "Test Dropbox-like Signer",
			issuer: "Test Dropbox-like Signer",
			certification: false,
			// signed-approval.pdf is an incremental update; ByteRange ends before EOF.
			coversWholeFile: false,
		})
		// The CMS signingTime (or /M, 2026-12-02 11:30:41 +08:00).
		expect(sig?.signingTime).toBe("2026-12-02T03:30:41.000Z")
		expect(summary.provider).toBe("Dropbox Sign")
	})

	it("marks a certified (DocMDP P=1) signature", () => {
		const summary = inspectPriorPdfSignatures(fixture("signed-certified-nochange.pdf"))
		expect(summary.certified).toBe(true)
		expect(summary.docMdpPermission).toBe(1)
		expect(summary.signatures[0]).toMatchObject({ certification: true, docMdpPermission: 1 })
	})

	it("reads a DocuSign-style signature appended to a cross-reference-stream file", () => {
		const summary = inspectPriorPdfSignatures(fixture("docusign-like-xrefstream-signed.pdf"))
		expect(summary.signatures).toHaveLength(1)
		expect(summary.signatures[0]).toMatchObject({
			signerName: "Maria Santos",
			issuer: "DocuSign Test Signing CA",
			issuerOrganization: "DocuSign, Inc.",
			reason: "Signed with DocuSign",
			provider: "DocuSign",
			certification: false,
		})
		expect(summary.provider).toBe("DocuSign")
	})

	it("reports nothing for an unsigned file", () => {
		expect(inspectPriorPdfSignatures(fixture("base.pdf"))).toEqual({
			signatures: [],
			certified: false,
			docMdpPermission: null,
			provider: null,
		})
	})

	it("survives a garbage /Contents", () => {
		const pdf = ascii(
			"%PDF-1.4\n5 0 obj\n<< /Type /Sig /Contents <00112233> /ByteRange [0 10 20 30] /M (D:20250101120000Z) /Name (A. Signer) >>\nendobj\n"
		)
		const summary = inspectPriorPdfSignatures(pdf)
		expect(summary.signatures[0]).toMatchObject({
			signerName: "A. Signer",
			issuer: null,
			signingTime: "2025-01-01T12:00:00.000Z",
		})
	})
})

describe("helpers", () => {
	it("parses PDF dates with offsets", () => {
		expect(parsePdfDate("D:20261202113041+08'00'")).toBe("2026-12-02T03:30:41.000Z")
		expect(parsePdfDate("D:2026")).toBe("2026-01-01T00:00:00.000Z")
		expect(parsePdfDate("garbage")).toBeNull()
		expect(parsePdfDate(null)).toBeNull()
	})

	it("names providers from certificate or producer text", () => {
		expect(detectSignatureProvider(["HelloSign"])).toBe("Dropbox Sign")
		expect(detectSignatureProvider([null, "Adobe Acrobat Sign"])).toBe("Adobe Acrobat Sign")
		expect(detectSignatureProvider(["Some CA"])).toBeNull()
	})

	it("has the exact notice text", () => {
		expect(PRESIGNED_PDF_NOTICE).toBe(
			"This PDF already has a digital signature. The notarized copy will carry the notarial seal; the original signed file is kept on record."
		)
	})
})
