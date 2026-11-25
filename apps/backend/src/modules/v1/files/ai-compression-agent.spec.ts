import { randomBytes } from "node:crypto"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { deflateSync } from "node:zlib"
import { PDFDocument, StandardFonts } from "pdf-lib"

import {
	AI_COMPRESSION_AGENT_NAME,
	AI_COMPRESSION_MIN_INPUT_BYTES,
	compressPdfBytes,
	imageBytesToPdf,
	keepsImagesAsImages,
	runAiCompressionAgent,
	safeUnlink,
} from "./ai-compression-agent"
import { AiCompressionAgentService } from "./ai-compression-agent.service"

async function makeBloatedPdf(): Promise<Uint8Array> {
	const doc = await PDFDocument.create()
	const font = await doc.embedFont(StandardFonts.Helvetica)
	const page = doc.addPage([612, 792])
	page.drawText("AI Compression Agent fixture", { x: 50, y: 700, size: 14, font })
	// Save without object streams, then append junk via a second save cycle to create bloat-ish bytes.
	const first = await doc.save({ useObjectStreams: false })
	const reload = await PDFDocument.load(first)
	const page2 = reload.addPage([612, 792])
	page2.drawText("extra page for size", { x: 50, y: 700, size: 12, font })
	return reload.save({ useObjectStreams: false })
}

describe("ai-compression-agent", () => {
	it("re-serializes PDFs with object streams", async () => {
		const input = await makeBloatedPdf()
		const out = await compressPdfBytes(input)
		expect(out.byteLength).toBeGreaterThan(100)
		const loaded = await PDFDocument.load(out)
		expect(loaded.getPageCount()).toBeGreaterThanOrEqual(1)
	})

	it("converts jpeg-like png buffer path for imageBytesToPdf with png", async () => {
		// Minimal valid 1x1 PNG
		const png = Buffer.from(
			"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
			"base64"
		)
		const pdf = await imageBytesToPdf(png, "image/png", "dot.png")
		const loaded = await PDFDocument.load(pdf)
		expect(loaded.getPageCount()).toBe(1)
	})

	it("skips files below the size threshold", async () => {
		// Size is checked before the file is opened, so no PDF fixture is required.
		const result = await runAiCompressionAgent({
			filePath: "/tmp/ai-compress-below-threshold.pdf",
			mime: "application/pdf",
			originalName: "tiny.pdf",
			originalSizeBytes: AI_COMPRESSION_MIN_INPUT_BYTES - 1,
		})
		expect(result.status).toBe("skipped")
		expect(result.reason).toBe("below_min_size")
		expect(result.agent).toBe(AI_COMPRESSION_AGENT_NAME)
		expect(result.outputPath).toBeUndefined()
	})
})

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
	let c = n
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
	return c >>> 0
})

function crc32(bytes: Buffer): number {
	let crc = 0xffffffff
	for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
	return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
	const length = Buffer.alloc(4)
	length.writeUInt32BE(data.length)
	const typed = Buffer.concat([Buffer.from(type, "latin1"), data])
	const crc = Buffer.alloc(4)
	crc.writeUInt32BE(crc32(typed))
	return Buffer.concat([length, typed, crc])
}

/** A valid RGB PNG of noise, so it doesn't deflate below the agent's 100KB floor. */
function noisePng(width: number, height: number): Buffer {
	const raw = randomBytes((width * 3 + 1) * height)
	for (let y = 0; y < height; y++) raw[y * (width * 3 + 1)] = 0
	const header = Buffer.alloc(13)
	header.writeUInt32BE(width, 0)
	header.writeUInt32BE(height, 4)
	header[8] = 8
	header[9] = 2
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		pngChunk("IHDR", header),
		pngChunk("IDAT", deflateSync(raw)),
		pngChunk("IEND", Buffer.alloc(0)),
	])
}

/** Many pages saved without object streams: over 100KB, and recompresses by well over 5%. */
async function makeLargeUncompressedPdf(): Promise<Uint8Array> {
	const doc = await PDFDocument.create()
	const font = await doc.embedFont(StandardFonts.Helvetica)
	for (let i = 0; i < 400; i++) {
		doc.addPage([612, 792]).drawText(`page ${i}`, { x: 50, y: 700, size: 12, font })
	}
	return doc.save({ useObjectStreams: false })
}

const ascii = (bytes: Uint8Array, length: number) =>
	Buffer.from(bytes.subarray(0, length)).toString("latin1")

describe("ai-compression-agent purposes (T-013)", () => {
	let dir: string
	const outputs: string[] = []

	beforeAll(async () => {
		dir = await mkdtemp(join(tmpdir(), "ai-compress-t013-"))
	})

	afterEach(async () => {
		await Promise.all(outputs.splice(0).map(path => safeUnlink(path)))
	})

	afterAll(async () => {
		await rm(dir, { recursive: true, force: true })
	})

	async function fixture(name: string, bytes: Uint8Array): Promise<string> {
		const path = join(dir, name)
		await writeFile(path, bytes)
		return path
	}

	it("keeps only QChat images as images", () => {
		expect(keepsImagesAsImages("dm_attachment")).toBe(true)
		expect(keepsImagesAsImages("appointment_attachment")).toBe(false)
		expect(keepsImagesAsImages("qs_original")).toBe(false)
		expect(keepsImagesAsImages(undefined)).toBe(false)
	})

	it("leaves a QChat PNG of 100KB or more as a PNG", async () => {
		const png = noisePng(300, 300)
		expect(png.length).toBeGreaterThanOrEqual(AI_COMPRESSION_MIN_INPUT_BYTES)
		const result = await runAiCompressionAgent({
			filePath: await fixture("photo.png", png),
			mime: "image/png",
			originalName: "photo.png",
			originalSizeBytes: png.length,
			purpose: "dm_attachment",
		})
		expect(result.status).toBe("skipped")
		expect(result.reason).toBe("image_kept_for_purpose")
		expect(result.mime).toBe("image/png")
		expect(result.outputPath).toBeUndefined()
		expect(result.suggestedFileName).toBeUndefined()
	})

	it("leaves a QChat JPEG of 100KB or more as a JPEG, even when named by extension only", async () => {
		const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(150_000)])
		for (const mime of ["image/jpeg", "image/jpg", "application/octet-stream"]) {
			const result = await runAiCompressionAgent({
				filePath: await fixture("photo.jpg", jpeg),
				mime,
				originalName: "photo.jpg",
				originalSizeBytes: jpeg.length,
				purpose: "dm_attachment",
			})
			expect(result.status).toBe("skipped")
			expect(result.reason).toBe("image_kept_for_purpose")
			expect(result.mime).toBe(mime)
			expect(result.outputPath).toBeUndefined()
		}
	})

	it("still recompresses a QChat PDF", async () => {
		const pdf = await makeLargeUncompressedPdf()
		expect(pdf.length).toBeGreaterThanOrEqual(AI_COMPRESSION_MIN_INPUT_BYTES)
		const result = await runAiCompressionAgent({
			filePath: await fixture("brief.pdf", pdf),
			mime: "application/pdf",
			originalName: "brief.pdf",
			originalSizeBytes: pdf.length,
			purpose: "dm_attachment",
		})
		if (result.outputPath) outputs.push(result.outputPath)
		expect(result.status).toBe("applied")
		expect(result.mime).toBe("application/pdf")
		expect(result.suggestedFileName).toBe("brief.pdf")
		expect(result.finalBytes).toBeLessThan(pdf.length)
		expect(ascii(await readFile(result.outputPath!), 5)).toBe("%PDF-")
	})

	it.each(["appointment_attachment", "qs_original", undefined])(
		"still turns a PNG of 100KB or more into a PDF for %s",
		async purpose => {
			const png = noisePng(300, 300)
			const result = await runAiCompressionAgent({
				filePath: await fixture("scan.png", png),
				mime: "image/png",
				originalName: "scan.png",
				originalSizeBytes: png.length,
				...(purpose ? { purpose } : {}),
			})
			if (result.outputPath) outputs.push(result.outputPath)
			expect(result.status).toBe("applied")
			expect(result.mime).toBe("application/pdf")
			expect(result.suggestedFileName).toBe("scan.pdf")
			expect(ascii(await readFile(result.outputPath!), 5)).toBe("%PDF-")
		}
	)

	it("passes the upload purpose through the service", async () => {
		const previous = process.env.AI_COMPRESSION_AGENT_ENABLED
		delete process.env.AI_COMPRESSION_AGENT_ENABLED
		try {
			const png = noisePng(300, 300)
			const result = await new AiCompressionAgentService().optimizeUpload({
				filePath: await fixture("chat.png", png),
				mime: "image/png",
				originalName: "chat.png",
				originalSizeBytes: png.length,
				purpose: "dm_attachment",
			})
			expect(result?.status).toBe("skipped")
			expect(result?.reason).toBe("image_kept_for_purpose")
			expect(result?.mime).toBe("image/png")
		} finally {
			if (previous === undefined) delete process.env.AI_COMPRESSION_AGENT_ENABLED
			else process.env.AI_COMPRESSION_AGENT_ENABLED = previous
		}
	})
})
