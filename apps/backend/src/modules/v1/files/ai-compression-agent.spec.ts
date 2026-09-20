import { PDFDocument, StandardFonts } from "pdf-lib"

import {
	AI_COMPRESSION_AGENT_NAME,
	AI_COMPRESSION_MIN_INPUT_BYTES,
	compressPdfBytes,
	imageBytesToPdf,
	runAiCompressionAgent,
} from "./ai-compression-agent"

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
		const { writeFile, unlink } = await import("node:fs/promises")
		const { join } = await import("node:path")
		const { tmpdir } = await import("node:os")
		const path = join(tmpdir(), `ai-compress-test-${Date.now()}.pdf`)
		const tiny = await makeBloatedPdf()
		await writeFile(path, tiny)
		try {
			const result = await runAiCompressionAgent({
				filePath: path,
				mime: "application/pdf",
				originalName: "tiny.pdf",
				originalSizeBytes: Math.min(tiny.byteLength, AI_COMPRESSION_MIN_INPUT_BYTES - 1),
			})
			expect(result.status).toBe("skipped")
			expect(result.reason).toBe("below_min_size")
			expect(result.agent).toBe(AI_COMPRESSION_AGENT_NAME)
		} finally {
			await unlink(path)
		}
	})
})
