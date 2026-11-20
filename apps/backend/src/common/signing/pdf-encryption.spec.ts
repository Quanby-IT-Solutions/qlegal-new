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

	it("the byte check alone is enough to refuse", () => {
		const pdf = Buffer.concat([classicPdf(""), Buffer.from("% /Encrypt\n", "latin1")])
		expect(pdfTrailerEncrypted(pdf)).toBe(false)
		expect(pdfIsEncrypted(pdf)).toBe(true)
	})

	it("garbage is not reported as encrypted", () => {
		expect(pdfIsEncrypted(Buffer.from("not a pdf"))).toBe(false)
		expect(pdfIsEncrypted(new Uint8Array())).toBe(false)
	})
})
