import { readFileSync } from "node:fs"
import { join } from "node:path"

import { pdfBytesMentionEncrypt, pdfIsEncrypted, pdfTrailerEncrypted } from "./pdf-encryption"

function classicPdf(trailerExtra: string): Buffer {
	const body = "%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n"
	const xrefAt = Buffer.byteLength(body, "latin1")
	return Buffer.from(
		`${body}xref\n0 2\n0000000000 65535 f \n0000000009 00000 n \ntrailer\n<< /Size 2 /Root 1 0 R ${trailerExtra}>>\nstartxref\n${xrefAt}\n%%EOF\n`,
		"latin1"
	)
}

describe("pdf-encryption", () => {
	it("an unencrypted file passes both checks", () => {
		const pdf = classicPdf("")
		expect(pdfBytesMentionEncrypt(pdf)).toBe(false)
		expect(pdfTrailerEncrypted(pdf)).toBe(false)
		expect(pdfIsEncrypted(pdf)).toBe(false)
	})

	it("a trailer /Encrypt entry is found", () => {
		const pdf = classicPdf("/Encrypt 5 0 R ")
		expect(pdfTrailerEncrypted(pdf)).toBe(true)
		expect(pdfIsEncrypted(pdf)).toBe(true)
	})

	it("a document that only mentions /Encrypt is not refused (parsed trailer, not text)", () => {
		const pdf = Buffer.concat([classicPdf(""), Buffer.from("% /Encrypt\n", "latin1")])
		expect(pdfBytesMentionEncrypt(pdf)).toBe(true)
		expect(pdfTrailerEncrypted(pdf)).toBe(false)
		expect(pdfIsEncrypted(pdf)).toBe(false)
	})

	it("with no readable trailer, a mention still refuses (safe side)", () => {
		const pdf = Buffer.from("%PDF-1.7\n1 0 obj\n<< /Encrypt 2 0 R >>\nendobj\n", "latin1")
		expect(pdfIsEncrypted(pdf)).toBe(true)
	})

	it.each([
		["enc-owner-aes256.pdf", true],
		["xrefstream-enc-owner-aes256.pdf", true],
		["incremental-over-encrypted.pdf", true],
		["signed-then-encrypted.pdf", true],
		["mentions-encrypt.pdf", false],
		["signed-approval.pdf", false],
	])("fixture %s: encrypted=%s", (name, encrypted) => {
		const bytes = readFileSync(
			join(
				__dirname,
				"../../../../../packages/contracts/src/utils/__fixtures__/presigned-pdf",
				name
			)
		)
		expect(pdfIsEncrypted(bytes)).toBe(encrypted)
	})

	it("garbage is not reported as encrypted", () => {
		expect(pdfIsEncrypted(Buffer.from("not a pdf"))).toBe(false)
		expect(pdfIsEncrypted(new Uint8Array())).toBe(false)
	})
})
