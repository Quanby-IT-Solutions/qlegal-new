import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
	sniffDmAttachmentMime,
	sniffDocumentMime,
	withSniffedCommissionCertificateMime,
	withSniffedDmAttachmentMime,
} from "./sniff-upload-mime"

const bytes = (...values: number[]) => Uint8Array.from(values)
const ascii = (text: string) => Uint8Array.from(Buffer.from(text, "latin1"))

describe("sniffDocumentMime", () => {
	it("recognises PDF, PNG, JPEG and WEBP by their first bytes", () => {
		expect(sniffDocumentMime(ascii("%PDF-1.7\n"))).toBe("application/pdf")
		expect(sniffDocumentMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe(
			"image/png"
		)
		expect(sniffDocumentMime(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg")
		expect(sniffDocumentMime(ascii("RIFF\u0000\u0000\u0000\u0000WEBPVP8 "))).toBe("image/webp")
	})

	it("returns null for anything else or too few bytes", () => {
		expect(sniffDocumentMime(ascii("<html><script>"))).toBeNull()
		expect(sniffDocumentMime(ascii("MZ\u0090\u0000"))).toBeNull()
		expect(sniffDocumentMime(ascii("RIFF\u0000\u0000\u0000\u0000WAVE"))).toBeNull()
		expect(sniffDocumentMime(ascii("%PD"))).toBeNull()
		expect(sniffDocumentMime(new Uint8Array())).toBeNull()
	})
})

describe("withSniffedCommissionCertificateMime", () => {
	let dir: string
	beforeAll(async () => {
		dir = await mkdtemp(join(tmpdir(), "t007-sniff-"))
	})
	afterAll(async () => {
		await rm(dir, { recursive: true, force: true })
	})

	const fileAt = async (name: string, content: string, mimetype: string) => {
		const path = join(dir, name)
		await writeFile(path, Buffer.from(content, "latin1"))
		return { path, mimetype, originalname: name, size: content.length } as Express.Multer.File
	}

	it("replaces the client's type with the sniffed one", async () => {
		const file = await fileAt("cert.png", "%PDF-1.4 body", "image/png")
		await expect(withSniffedCommissionCertificateMime(file)).resolves.toMatchObject({
			mimetype: "application/pdf",
			path: file.path,
		})
	})

	it("refuses a file whose bytes are not an allowed type, whatever the client said", async () => {
		const file = await fileAt("cert.pdf", "<html>not a pdf</html>", "application/pdf")
		await expect(withSniffedCommissionCertificateMime(file)).rejects.toThrow(
			"Commission certificates must be a PDF, PNG, JPG, or WEBP file"
		)
	})
})

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

describe("sniffDmAttachmentMime (T-013)", () => {
	it("recognises every QChat image type and PDF by its first bytes", () => {
		expect(sniffDmAttachmentMime(ascii("%PDF-1.7\n"))).toBe("application/pdf")
		expect(sniffDmAttachmentMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe(
			"image/png"
		)
		expect(sniffDmAttachmentMime(bytes(0xff, 0xd8, 0xff, 0xdb))).toBe("image/jpeg")
		expect(sniffDmAttachmentMime(ascii("RIFF\u0000\u0000\u0000\u0000WEBPVP8 "))).toBe("image/webp")
		expect(sniffDmAttachmentMime(ascii("GIF89a\u0001\u0000"))).toBe("image/gif")
		expect(sniffDmAttachmentMime(ascii("GIF87a\u0001\u0000"))).toBe("image/gif")
		expect(
			sniffDmAttachmentMime(ascii("BM\u0036\u0010\u0000\u0000\u0000\u0000\u0000\u0000\u0036"))
		).toBe("image/bmp")
	})

	it("takes a ZIP as a DOCX only when the client called it one", () => {
		const zip = bytes(0x50, 0x4b, 0x03, 0x04, 0x14, 0x00)
		expect(sniffDmAttachmentMime(zip, { mime: DOCX })).toBe(DOCX)
		expect(sniffDmAttachmentMime(zip, { mime: "", fileName: "Brief.DOCX" })).toBe(DOCX)
		expect(
			sniffDmAttachmentMime(zip, { mime: "application/zip", fileName: "archive.zip" })
		).toBeNull()
		expect(sniffDmAttachmentMime(zip)).toBeNull()
	})

	it("refuses SVG, HTML, scripts and lookalikes whatever the client said", () => {
		const svg = ascii('<svg xmlns="http://www.w3.org/2000/svg"><script>')
		expect(sniffDmAttachmentMime(svg, { mime: "image/svg+xml", fileName: "x.svg" })).toBeNull()
		expect(sniffDmAttachmentMime(svg, { mime: "image/png", fileName: "x.png" })).toBeNull()
		expect(sniffDmAttachmentMime(ascii("<?xml version"), { mime: "image/png" })).toBeNull()
		expect(sniffDmAttachmentMime(ascii("<html><script>"), { mime: "application/pdf" })).toBeNull()
		expect(sniffDmAttachmentMime(ascii("BMnot a bitmap"))).toBeNull()
		expect(sniffDmAttachmentMime(ascii("GIF8"))).toBeNull()
		expect(sniffDmAttachmentMime(new Uint8Array())).toBeNull()
	})
})

describe("withSniffedDmAttachmentMime (T-013)", () => {
	let dir: string
	beforeAll(async () => {
		dir = await mkdtemp(join(tmpdir(), "t013-sniff-"))
	})
	afterAll(async () => {
		await rm(dir, { recursive: true, force: true })
	})

	const fileAt = async (name: string, content: Uint8Array, mimetype: string) => {
		const path = join(dir, name)
		await writeFile(path, content)
		return { path, mimetype, originalname: name, size: content.length } as Express.Multer.File
	}

	it("stores what the bytes are, not what the client said", async () => {
		const png = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0)
		const file = await fileAt("photo.jpg", png, "image/jpeg")
		await expect(withSniffedDmAttachmentMime(file)).resolves.toMatchObject({
			mimetype: "image/png",
			path: file.path,
			originalname: "photo.jpg",
		})
		const jpeg = await fileAt("photo.jpeg", bytes(0xff, 0xd8, 0xff, 0xe0, 0), "image/jpg")
		await expect(withSniffedDmAttachmentMime(jpeg)).resolves.toMatchObject({
			mimetype: "image/jpeg",
		})
	})

	it("refuses an SVG with the web's message", async () => {
		const file = await fileAt("logo.svg", ascii("<svg onload=alert(1)>"), "image/svg+xml")
		await expect(withSniffedDmAttachmentMime(file)).rejects.toThrow(
			"Only images, PDF, and DOCX files are allowed."
		)
	})
})
