import {
	DOCONCHAIN_UPLOAD_FILENAME,
	buildDoconchainCreateProjectMultipart,
	buildDoconchainMultipartBody,
	multipartContainsIntactPdf,
	sanitizeDoconchainMultipartFilename,
} from "./doconchain-multipart"

describe("doconchain-multipart", () => {
	const boundary = "QLDCtestboundary"
	const pdf = Buffer.from("%PDF-1.7\n% adversarial payload\n%%EOF\n")

	it("uses a fixed ASCII upload filename for create-project", () => {
		expect(DOCONCHAIN_UPLOAD_FILENAME).toBe("document.pdf")
		const body = buildDoconchainCreateProjectMultipart({
			boundary,
			fields: {
				document_stamp: '{"name":"Deed of \\"Sale\\""}',
				document_password: "secret",
			},
			pdf,
		})
		const textHead = body.subarray(0, 400).toString("utf8")
		expect(textHead).toContain(`filename="${DOCONCHAIN_UPLOAD_FILENAME}"`)
		expect(textHead).toMatch(/filename="document\.pdf"/)
		expect(textHead).not.toMatch(/filename="[^"]*Sale[^"]*"/)
		expect(multipartContainsIntactPdf(body, pdf)).toBe(true)
	})

	it("keeps PDF bytes intact even if a caller passes a hostile filename", () => {
		const hostile = 'Deed of "Sale"\r\nContent-Disposition: form-data; name="x"\n文件.pdf'
		const body = buildDoconchainMultipartBody(
			boundary,
			{ document_password: "x" },
			{
				file: {
					filename: hostile,
					contentType: "application/pdf",
					data: pdf,
				},
			}
		)
		const head = body.subarray(0, 350).toString("utf8")
		expect(head).not.toMatch(/\r\nContent-Disposition: form-data; name="x"/)
		expect(head).toMatch(/filename="[^"\r\n]+"/)
		expect(multipartContainsIntactPdf(body, pdf)).toBe(true)
	})

	it("sanitizes quotes, CRLF, unicode, and empty names", () => {
		expect(sanitizeDoconchainMultipartFilename('Deed of "Sale"')).toBe("Deed_of_Sale.pdf")
		expect(sanitizeDoconchainMultipartFilename("a\r\nb.pdf")).toBe("ab.pdf")
		expect(sanitizeDoconchainMultipartFilename("文件")).toBe(DOCONCHAIN_UPLOAD_FILENAME)
		expect(sanitizeDoconchainMultipartFilename('""')).toBe(DOCONCHAIN_UPLOAD_FILENAME)
		expect(sanitizeDoconchainMultipartFilename("")).toBe(DOCONCHAIN_UPLOAD_FILENAME)
	})

	it("create-project body ignores title-like field values for the file part name", () => {
		const title = 'SPA "Lot 12" — Pagpapatunay\r\n'
		const body = buildDoconchainCreateProjectMultipart({
			boundary,
			fields: { document_stamp: JSON.stringify({ title }) },
			pdf,
		})
		expect(body.includes(Buffer.from(`filename="${title}"`, "utf8"))).toBe(false)
		expect(body.includes(Buffer.from(`filename="${DOCONCHAIN_UPLOAD_FILENAME}"`, "utf8"))).toBe(
			true
		)
		expect(multipartContainsIntactPdf(body, pdf)).toBe(true)
	})
})
