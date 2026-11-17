import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { sniffDocumentMime, withSniffedCommissionCertificateMime } from "./sniff-upload-mime"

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
