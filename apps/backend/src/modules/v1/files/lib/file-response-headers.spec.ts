import {
	contentDisposition,
	downloadFileName,
	FILE_RESPONSE_CSP,
	fileResponseHeaders,
	isInlineSafeMime,
	signedUrlResponseOverrides,
} from "./file-response-headers"

describe("file response headers (T-013)", () => {
	it("shows raster images, PDF, audio and video in place, and nothing else", () => {
		for (const mime of [
			"image/png",
			"image/jpeg",
			"image/jpg",
			"image/gif",
			"image/webp",
			"image/bmp",
			"application/pdf",
			"video/mp4",
			"audio/webm",
			"IMAGE/PNG; charset=binary",
		]) {
			expect(isInlineSafeMime(mime)).toBe(true)
		}
		for (const mime of [
			"image/svg+xml",
			"text/html",
			"application/xhtml+xml",
			"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			"application/octet-stream",
			"",
			null,
		]) {
			expect(isInlineSafeMime(mime)).toBe(false)
		}
	})

	it("streams an image inline with nosniff, the sandbox CSP and an RFC 5987 name", () => {
		expect(fileResponseHeaders({ contentType: "image/png", fileName: "photo.png" })).toEqual({
			"Content-Type": "image/png",
			"X-Content-Type-Options": "nosniff",
			"Content-Disposition": `inline; filename="photo.png"; filename*=UTF-8''photo.png`,
			"Content-Security-Policy": FILE_RESPONSE_CSP,
		})
		expect(FILE_RESPONSE_CSP).toContain("sandbox")
		expect(FILE_RESPONSE_CSP).toContain("default-src 'none'")
	})

	it("makes an image or PDF an attachment when a download is asked for", () => {
		for (const contentType of ["image/jpeg", "application/pdf"]) {
			expect(
				fileResponseHeaders({ contentType, fileName: "a.jpg", download: true })[
					"Content-Disposition"
				]
			).toBe(`attachment; filename="a.jpg"; filename*=UTF-8''a.jpg`)
		}
	})

	it("leaves a PDF viewable inline: no sandbox CSP", () => {
		expect(fileResponseHeaders({ contentType: "application/pdf", fileName: "a.pdf" })).toEqual({
			"Content-Type": "application/pdf",
			"X-Content-Type-Options": "nosniff",
			"Content-Disposition": `inline; filename="a.pdf"; filename*=UTF-8''a.pdf`,
		})
	})

	it("serves image/jpg as image/jpeg", () => {
		expect(
			fileResponseHeaders({ contentType: "image/jpg", fileName: "a.jpg" })["Content-Type"]
		).toBe("image/jpeg")
	})

	it("always sends SVG, HTML, DOCX and unknown types as attachments under the sandbox CSP", () => {
		for (const contentType of [
			"image/svg+xml",
			"text/html",
			"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			"application/octet-stream",
		]) {
			for (const download of [false, true]) {
				const headers = fileResponseHeaders({ contentType, fileName: "Brief.docx", download })
				expect(headers["Content-Disposition"]).toBe(
					`attachment; filename="Brief.docx"; filename*=UTF-8''Brief.docx`
				)
				expect(headers["Content-Security-Policy"]).toBe(FILE_RESPONSE_CSP)
				expect(headers["X-Content-Type-Options"]).toBe("nosniff")
			}
		}
	})

	it("builds a disposition no file name can break out of", () => {
		const header = contentDisposition(
			"attachment",
			'../../evil"; filename=x.html\r\nSet-Cookie: a=b'
		)
		expect(header).not.toMatch(/[\r\n]/)
		expect(header.startsWith('attachment; filename="')).toBe(true)
		const quoted = /filename="([^"]*)"/.exec(header)?.[1]
		expect(quoted).toBeDefined()
		expect(quoted).not.toContain("/")
		expect(header.match(/"/g)).toHaveLength(2)
		expect(contentDisposition("attachment", "Résumé (final).docx")).toBe(
			`attachment; filename="Resume (final).docx"; filename*=UTF-8''R%C3%A9sum%C3%A9%20%28final%29.docx`
		)
		expect(contentDisposition("inline", "")).toBe(
			`inline; filename="download"; filename*=UTF-8''download`
		)
	})

	it("names a download from its key and type", () => {
		const key = "QuanbyLegal/Firm/Person/documents/sub/obj"
		expect(
			downloadFileName({
				s3Key: `${key}/Brief.docx`,
				mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
				fileId: "f",
			})
		).toBe("Brief.docx")
		expect(
			downloadFileName({ s3Key: `${key}/photo.pdf.original`, mime: "image/png", fileId: "f" })
		).toBe("photo.png")
		expect(downloadFileName({ s3Key: `${key}/photo.jpeg`, mime: "image/jpeg", fileId: "f" })).toBe(
			"photo.jpeg"
		)
		expect(downloadFileName({ s3Key: `${key}/logo.svg`, mime: "image/svg+xml", fileId: "f" })).toBe(
			"logo.svg"
		)
		expect(downloadFileName({ s3Key: "", mime: "application/pdf", fileId: "f1" })).toBe(
			"file-f1.pdf"
		)
		expect(downloadFileName({ s3Key: null, mime: "text/x-unknown", fileId: "f1" })).toBe("file-f1")
	})

	it("signs with the stored type and the same disposition rule", () => {
		expect(signedUrlResponseOverrides({ mime: "image/png", fileName: "a.png" })).toEqual({
			responseContentType: "image/png",
			responseContentDisposition: `inline; filename="a.png"; filename*=UTF-8''a.png`,
		})
		expect(signedUrlResponseOverrides({ mime: "image/jpg", fileName: "a.jpg" })).toMatchObject({
			responseContentType: "image/jpeg",
		})
		expect(
			signedUrlResponseOverrides({
				mime: "video/webm",
				forcedContentType: "video/mp4",
				fileName: "r.webm",
			})
		).toEqual({
			responseContentType: "video/mp4",
			responseContentDisposition: `inline; filename="r.webm"; filename*=UTF-8''r.webm`,
		})
		expect(signedUrlResponseOverrides({ mime: "image/svg+xml", fileName: "logo.svg" })).toEqual({
			responseContentType: "image/svg+xml",
			responseContentDisposition: `attachment; filename="logo.svg"; filename*=UTF-8''logo.svg`,
		})
		expect(signedUrlResponseOverrides({ mime: null, fileName: "x" })).toEqual({
			responseContentDisposition: `attachment; filename="x"; filename*=UTF-8''x`,
		})
	})
})
