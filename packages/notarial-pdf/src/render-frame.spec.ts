import { crc32, deflateSync } from "node:zlib"
import {
	decodePDFRawStream,
	PDFArray,
	PDFDocument,
	PDFRawStream,
	rgb,
	StandardFonts,
} from "pdf-lib"
import QRCode from "qrcode"

import { loadNotarialAssets, readNotarialAsset } from "./assets.js"
import { NotarialRenderError } from "./errors.js"
import {
	A4_PAGE_HEIGHT,
	A4_PAGE_WIDTH,
	CARD_PAD,
	FRAME_MARGIN,
	LOGO_HEIGHT,
	MIN_FRAME_SCALE,
	notarialFrameScale,
	SEAL_CARD_HEIGHT,
	SEAL_CARD_WIDTH,
	SEAL_SLOT,
} from "./frame-geometry.js"
import {
	compositedSealRgb,
	layoutNotarialFrame,
	renderNotarialFrame,
	trimSignaturePngToInk,
} from "./render-frame.js"
import { colorImageObjects, imageSize, imageSoftMaskBytes } from "./testing/pdf-images.js"
import { extractPdfText } from "./testing/pdf-text.js"

const VERIFY_URL = "https://qsign.example.com/verify/QS-7F3KM-9D2BX"

const notary = { name: "Simon Simone", rollNumber: "29395" }

/** A small portrait PNG so the seal's aspect ratio is not 1. */
function sealPng(): Uint8Array {
	return png(8, 12, (x, y) => {
		const inside = x > 0 && y > 0 && x < 7 && y < 11
		return inside ? [0xb0, 0x20, 0x30, 255] : [0, 0, 0, 0]
	})
}

function png(
	width: number,
	height: number,
	pixel: (x: number, y: number) => [number, number, number, number]
): Uint8Array {
	const raw = Buffer.alloc(height * (1 + width * 4))
	for (let y = 0; y < height; y++) {
		const row = y * (1 + width * 4)
		raw[row] = 0
		for (let x = 0; x < width; x++) {
			const [r, g, b, a] = pixel(x, y)
			const o = row + 1 + x * 4
			raw[o] = r
			raw[o + 1] = g
			raw[o + 2] = b
			raw[o + 3] = a
		}
	}
	const ihdr = Buffer.alloc(13)
	ihdr.writeUInt32BE(width, 0)
	ihdr.writeUInt32BE(height, 4)
	ihdr[8] = 8
	ihdr[9] = 6
	const crc = (body: Buffer) => {
		let c = ~0
		for (let i = 0; i < body.length; i++) {
			c ^= body[i]!
			for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
		}
		return ~c >>> 0
	}
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type), data])
		const out = Buffer.alloc(12 + data.length)
		out.writeUInt32BE(data.length, 0)
		body.copy(out, 4)
		out.writeUInt32BE(crc(body), 8 + data.length)
		return out
	}
	return new Uint8Array(
		Buffer.concat([
			Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
			chunk("IHDR", ihdr),
			chunk("IDAT", deflateSync(raw)),
			chunk("IEND", Buffer.alloc(0)),
		])
	)
}

function pngFile(options: {
	width: number
	height: number
	bitDepth: number
	color: number
	interlace: number
	samples: number[]
	palette?: Buffer
	trns?: Buffer
}): Uint8Array {
	const ihdr = Buffer.alloc(13)
	ihdr.writeUInt32BE(options.width, 0)
	ihdr.writeUInt32BE(options.height, 4)
	ihdr[8] = options.bitDepth
	ihdr[9] = options.color
	ihdr[12] = options.interlace
	const channels = options.color === 2 ? 3 : options.color === 6 ? 4 : options.color === 4 ? 2 : 1
	const rowBytes = Math.ceil((options.width * channels * options.bitDepth) / 8)
	const raw = Buffer.alloc(options.height * (1 + rowBytes))
	let sample = 0
	for (let y = 0; y < options.height; y++) {
		raw[y * (1 + rowBytes)] = 0
		if (options.bitDepth >= 8) {
			for (let i = 0; i < rowBytes; i++) {
				raw[y * (1 + rowBytes) + 1 + i] = options.samples[sample++] ?? 0
			}
		}
	}
	const crc = (body: Buffer) => {
		let c = ~0
		for (let i = 0; i < body.length; i++) {
			c ^= body[i]!
			for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
		}
		return ~c >>> 0
	}
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type), data])
		const out = Buffer.alloc(12 + data.length)
		out.writeUInt32BE(data.length, 0)
		body.copy(out, 4)
		out.writeUInt32BE(crc(body), 8 + data.length)
		return out
	}
	const parts = [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr)]
	if (options.palette) parts.push(chunk("PLTE", options.palette))
	if (options.trns) parts.push(chunk("tRNS", options.trns))
	parts.push(chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)))
	return new Uint8Array(Buffer.concat(parts))
}

function paletteSeal(transparent: boolean): Uint8Array {
	return pngFile({
		width: 2,
		height: 2,
		bitDepth: 8,
		color: 3,
		interlace: 0,
		samples: [0, 1, 1, 0],
		palette: Buffer.from([0xb0, 0x20, 0x30, 0x20, 0x40, 0xb0]),
		trns: transparent ? Buffer.from([255, 0]) : undefined,
	})
}

function grayscaleSeal(): Uint8Array {
	return pngFile({
		width: 2,
		height: 2,
		bitDepth: 8,
		color: 0,
		interlace: 0,
		samples: [20, 40, 60, 80],
	})
}

/** Two 16-bit gray samples, high byte carries the 8-bit tone. */
function grayscale16Seal(): Uint8Array {
	return pngFile({
		width: 2,
		height: 1,
		bitDepth: 16,
		color: 0,
		interlace: 0,
		samples: [0x10, 0x00, 0x80, 0x00],
	})
}

async function document(pages: number, size: [number, number]): Promise<PDFDocument> {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	for (let i = 0; i < pages; i++) {
		const page = pdf.addPage(size)
		page.drawText(`Body ${i + 1}`, { x: 72, y: size[1] / 2, size: 12, font, color: rgb(0, 0, 0) })
	}
	return pdf
}

async function framed(pages: number, size: [number, number], totalPages = pages) {
	const pdf = await document(pages, size)
	await renderNotarialFrame(pdf, {
		notary,
		sealImage: sealPng(),
		verifyUrl: VERIFY_URL,
		totalPages,
	})
	return pdf
}

function imageObjectCount(pdf: PDFDocument): number {
	return colorImageObjects(pdf).length
}

type Rect = { x: number; y: number; w: number; h: number }
type Matrix = [number, number, number, number, number, number]

function multiply(current: Matrix, operand: Matrix): Matrix {
	const [a, b, c, d, e, f] = current
	const [A, B, C, D, E, F] = operand
	return [
		a * A + c * B,
		b * A + d * B,
		a * C + c * D,
		b * C + d * D,
		a * E + c * F + e,
		b * E + d * F + f,
	]
}

function apply(m: Matrix, x: number, y: number): [number, number] {
	return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
}

/** Filled rectangles, reconstructed from pdf-lib's translated path operators. */
function filledRects(pdf: PDFDocument, pageIndex: number): Rect[] {
	const contents = pdf.getPage(pageIndex).node.Contents()
	if (!contents) return []
	const refs = contents instanceof PDFArray ? contents.asArray() : [contents]
	const rects: Rect[] = []

	for (const ref of refs) {
		const stream = pdf.context.lookup(ref)
		if (!(stream instanceof PDFRawStream)) continue
		const decoded = Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1")
		rects.push(...rectsInStream(decoded))
	}
	return rects
}

function rectsInStream(content: string): Rect[] {
	const tokens = content.match(/[-+]?(?:\d+\.\d+|\d+\.|\.\d+|\d+)|[A-Za-z*]+/g) ?? []
	const rects: Rect[] = []
	const stack: Matrix[] = [[1, 0, 0, 1, 0, 0]]
	let ctm: Matrix = [1, 0, 0, 1, 0, 0]
	const nums: number[] = []
	let path: Array<[number, number]> = []
	let cursor: [number, number] = [0, 0]

	const closeSubpath = () => {
		if (path.length === 4) {
			const xs = path.map(point => point[0])
			const ys = path.map(point => point[1])
			const minX = Math.min(...xs)
			const minY = Math.min(...ys)
			rects.push({
				x: minX,
				y: minY,
				w: Math.max(...xs) - minX,
				h: Math.max(...ys) - minY,
			})
		}
		path = []
	}
	const paint = closeSubpath

	for (const token of tokens) {
		if (/^[-+]?(?:\d+\.\d+|\d+\.|\.\d+|\d+)$/.test(token)) {
			nums.push(Number(token))
			continue
		}
		if (token === "q") {
			stack.push(ctm)
		} else if (token === "Q") {
			ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0]
		} else if (token === "cm" && nums.length >= 6) {
			const [a, b, c, d, e, f] = nums.slice(-6) as Matrix
			ctm = multiply(ctm, [a, b, c, d, e, f])
		} else if (token === "m" && nums.length >= 2) {
			// A QR is one fill holding many rectangle subpaths: close the last one.
			closeSubpath()
			cursor = apply(ctm, nums[nums.length - 2]!, nums[nums.length - 1]!)
			path = [cursor]
		} else if (token === "l" && nums.length >= 2) {
			cursor = apply(ctm, nums[nums.length - 2]!, nums[nums.length - 1]!)
			path.push(cursor)
		} else if (token === "n" || token === "S" || token === "s") {
			// A clip or a stroke, not a fill: drop the path so the next `m` does not report it.
			path = []
		} else if (token === "h") {
			// Close the path without duplicating the first corner.
		} else if (token === "f" || token === "f*" || token === "B" || token === "b") {
			paint()
		}
		nums.length = 0
	}
	return rects
}

function qrSquare(pageWidth: number, pageHeight: number) {
	const assets = loadNotarialAssets()
	const layout = layoutNotarialFrame(
		pageWidth,
		pageHeight,
		pngSize(assets.notarioPhLogo),
		pngSize(assets.quanbyLegalLogo)
	)
	const scale = layout.scale
	const slot = SEAL_SLOT * scale
	const pad = CARD_PAD * scale
	return {
		x: layout.card.x + layout.card.width - pad - slot,
		y: layout.card.y + (layout.card.height - slot) / 2,
		size: slot,
		scale,
	}
}

function expectSealPng(bytes: Uint8Array, message: string): NotarialRenderError {
	try {
		compositedSealRgb(bytes)
	} catch (error) {
		expect(error).toBeInstanceOf(NotarialRenderError)
		expect(error).toBeInstanceOf(Error)
		expect((error as Error).constructor).toBe(NotarialRenderError)
		expect((error as Error).message).toBe(message)
		return error as NotarialRenderError
	}
	throw new Error(`expected ${message}`)
}

/** IHDR dimensions only. The pixel buffer is never allocated, so a huge claim stays cheap. */
function ihdrPng(width: number, height: number, inflated?: Buffer): Uint8Array {
	const ihdr = Buffer.alloc(13)
	ihdr.writeUInt32BE(width, 0)
	ihdr.writeUInt32BE(height, 4)
	ihdr[8] = 8
	ihdr[9] = 6
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type), data])
		const out = Buffer.alloc(12 + data.length)
		out.writeUInt32BE(data.length, 0)
		body.copy(out, 4)
		out.writeUInt32BE(crc32(body), 8 + data.length)
		return out
	}
	return new Uint8Array(
		Buffer.concat([
			Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
			chunk("IHDR", ihdr),
			chunk("IDAT", deflateSync(inflated ?? Buffer.from([0, 0, 0, 0, 0]))),
			chunk("IEND", Buffer.alloc(0)),
		])
	)
}

function cutIdatInHalf(bytes: Uint8Array): Uint8Array {
	const buf = Buffer.from(bytes)
	let off = 8
	const parts: Buffer[] = [buf.subarray(0, 8)]
	while (off + 12 <= buf.length) {
		const len = buf.readUInt32BE(off)
		const type = buf.subarray(off + 4, off + 8).toString("ascii")
		const data = buf.subarray(off + 8, off + 8 + len)
		if (type === "IDAT") {
			const half = data.subarray(0, Math.floor(data.length / 2))
			const body = Buffer.concat([Buffer.from("IDAT"), half])
			const out = Buffer.alloc(12 + half.length)
			out.writeUInt32BE(half.length, 0)
			body.copy(out, 4)
			out.writeUInt32BE(crc32(body), 8 + half.length)
			parts.push(out)
		} else {
			parts.push(buf.subarray(off, off + 12 + len))
		}
		off += 12 + len
		if (type === "IEND") break
	}
	return new Uint8Array(Buffer.concat(parts))
}

function pngSize(bytes: Uint8Array): { width: number; height: number } {
	const buf = Buffer.from(bytes)
	return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

describe("trimSignaturePngToInk", () => {
	/** RGBA PNG dimensions, read straight off the IHDR. */
	const dims = (bytes: Uint8Array) => ({
		width: Buffer.from(bytes).readUInt32BE(16),
		height: Buffer.from(bytes).readUInt32BE(20),
	})

	it("crops a pad export to the ink's corner, not the whole canvas", () => {
		// 40×40 transparent canvas; dark ink only in the 4..12 square. A signer
		// who drew small in the top-left corner must not hand the certificate a
		// mostly-blank image.
		const padded = png(40, 40, (x, y) =>
			x >= 4 && x <= 12 && y >= 4 && y <= 12 ? [10, 10, 10, 255] : [0, 0, 0, 0]
		)
		const trimmed = trimSignaturePngToInk(padded)
		const { width, height } = dims(trimmed)
		// 9px of ink plus the 2% (min 1px) margin on each side, clamped at 0.
		expect(width).toBeLessThanOrEqual(12)
		expect(width).toBeGreaterThanOrEqual(9)
		expect(height).toBeLessThanOrEqual(12)
		expect(height).toBeGreaterThanOrEqual(9)
	})

	it("treats an opaque white background as blank, like a white pad export", () => {
		const whiteBacked = png(30, 30, (x, y) =>
			y >= 20 && y <= 24 && x >= 2 && x <= 27 ? [20, 20, 20, 255] : [255, 255, 255, 255]
		)
		const trimmed = trimSignaturePngToInk(whiteBacked)
		const { width, height } = dims(trimmed)
		expect(height).toBeLessThanOrEqual(8)
		expect(width).toBeGreaterThanOrEqual(26)
	})

	it("returns the original bytes when there is no ink to find", () => {
		const blank = png(10, 10, () => [0, 0, 0, 0])
		expect(trimSignaturePngToInk(blank)).toBe(blank)
	})

	it("returns the original bytes when the ink already fills the canvas", () => {
		const full = png(8, 8, () => [0, 0, 0, 255])
		expect(trimSignaturePngToInk(full)).toBe(full)
	})
})

describe("notarial assets", () => {
	it("reads each logo once and names a missing path", () => {
		const first = loadNotarialAssets()
		const second = loadNotarialAssets()
		expect(second).toBe(first)
		expect(first.notarioPhLogo.byteLength).toBeGreaterThan(0)
		expect(first.quanbyLegalLogo.byteLength).toBeGreaterThan(0)
		expect(() => readNotarialAsset("/tmp/qua159-missing-logo.png")).toThrow(NotarialRenderError)
		expect(() => readNotarialAsset("/tmp/qua159-missing-logo.png")).toThrow(
			"/tmp/qua159-missing-logo.png"
		)
	})
})

describe("renderNotarialFrame", () => {
	it("frames one A4 page and a caller-supplied page total", async () => {
		const pdf = await framed(1, [595, 842], 4)
		const text = extractPdfText(Buffer.from(await pdf.save()))

		expect(text).toContain("Page 1 of 4")
		expect(text).toContain("Roll of Attorneys No. 29395")
		expect(text).toContain("Electronic Notary Public")
		expect(text).toContain("Republic of the Philippines")
		expect(text).toContain("Simon Simone")
		expect(text).toContain("Body 1")
		expect(imageObjectCount(pdf)).toBe(3)
	})

	it("embeds the header logos with a soft mask and leaves the seal opaque", async () => {
		const pdf = await framed(1, [595, 842])
		await pdf.save()
		const assets = loadNotarialAssets()
		const notario = pngSize(assets.notarioPhLogo)
		const quanby = pngSize(assets.quanbyLegalLogo)
		const images = colorImageObjects(pdf)
		expect(images).toHaveLength(3)

		const logos = images.filter(({ image }) => {
			const { width, height } = imageSize(image)
			return (
				(width === notario.width && height === notario.height) ||
				(width === quanby.width && height === quanby.height)
			)
		})
		expect(logos).toHaveLength(2)
		for (const { image } of logos) {
			const mask = imageSoftMaskBytes(pdf, image)
			expect(mask, "header logos must keep their alpha").not.toBeNull()
			const { width, height } = imageSize(image)
			expect(mask!.byteLength).toBe(width * height)
			// Every official logo is fully transparent at the canvas corners.
			expect(mask![0]).toBe(0)
			expect(mask![width - 1]).toBe(0)
			expect(mask![(height - 1) * width]).toBe(0)
			expect(mask![mask!.byteLength - 1]).toBe(0)
		}

		const seals = images.filter(({ image }) => {
			const { width, height } = imageSize(image)
			return !(
				(width === notario.width && height === notario.height) ||
				(width === quanby.width && height === quanby.height)
			)
		})
		expect(seals).toHaveLength(1)
		expect(imageSoftMaskBytes(pdf, seals[0]!.image)).toBeNull()
	})

	it("frames three A4 pages with the same three images", async () => {
		const pdf = await framed(3, [595, 842])
		const text = extractPdfText(Buffer.from(await pdf.save()))

		expect(text).toContain("Page 1 of 3")
		expect(text).toContain("Page 2 of 3")
		expect(text).toContain("Page 3 of 3")
		expect(text).toContain("Roll of Attorneys No.")
		expect(text).toContain("Electronic Notary Public")
		expect(imageObjectCount(pdf)).toBe(3)
	})

	it("skips the seal card on trailing certificate pages but keeps their frame", async () => {
		const pdf = await document(2, [595, 842])
		await renderNotarialFrame(pdf, {
			notary,
			sealImage: sealPng(),
			verifyUrl: VERIFY_URL,
			totalPages: 2,
			certificatePages: 1,
		})
		const saved = await pdf.save()

		const pageText = async (index: number) => {
			const single = await PDFDocument.create()
			const [page] = await single.copyPages(await PDFDocument.load(saved), [index])
			single.addPage(page!)
			return extractPdfText(Buffer.from(await single.save()))
		}

		const first = await pageText(0)
		expect(first).toContain("Page 1 of 2")
		expect(first).toContain("Simon Simone")
		expect(first).toContain("Electronic Notary Public")

		const last = await pageText(1)
		expect(last).toContain("Page 2 of 2")
		expect(last).toContain("Body 2")
		expect(last).not.toContain("Simon Simone")
		expect(last).not.toContain("Electronic Notary Public")
		expect(last).not.toContain("Roll of Attorneys No.")
	})

	it("frames US Letter and A4 landscape inside the margins", async () => {
		for (const size of [
			[612, 792],
			[842, 595],
		] as const) {
			const pdf = await framed(1, [size[0], size[1]])
			const text = extractPdfText(Buffer.from(await pdf.save()))
			expect(text).toContain("Page 1 of 1")
			expect(text).toContain("Electronic Notary Public")

			const scale = notarialFrameScale(size[0], size[1])
			expect(scale).toBeGreaterThanOrEqual(MIN_FRAME_SCALE)
			const assets = loadNotarialAssets()
			const layout = layoutNotarialFrame(
				size[0],
				size[1],
				pngSize(assets.notarioPhLogo),
				pngSize(assets.quanbyLegalLogo)
			)
			expect(layout.scale).toBeCloseTo(scale, 5)
			expect(layout.leftLogo.height).toBeCloseTo(LOGO_HEIGHT * scale, 5)
			expect(layout.leftLogo.x).toBeCloseTo(FRAME_MARGIN * scale, 5)
			expect(layout.leftLogo.x + layout.leftLogo.width).toBeLessThanOrEqual(layout.rightLogo.x)
			expect(layout.card.x).toBeGreaterThanOrEqual(layout.margin)
			expect(layout.card.y).toBeGreaterThan(layout.footerBaseline)
			const qr = qrSquare(size[0], size[1])
			expect(qr.x).toBeGreaterThanOrEqual(layout.margin)
			expect(qr.x + qr.size).toBeLessThanOrEqual(size[0] - layout.margin)
		}
	})

	it("draws a QR whose modules match QRCode.create cell by cell", async () => {
		const size: [number, number] = [595, 842]
		const pdf = await framed(1, size)
		const qr = qrSquare(size[0], size[1])
		const saved = await PDFDocument.load(await pdf.save())
		const expected = QRCode.create(VERIFY_URL, { errorCorrectionLevel: "M" })
		const quiet = 2
		const moduleSize = qr.size / (expected.modules.size + quiet * 2)
		const rects = filledRects(saved, 0).filter(rect => rect.w < qr.size / 2 && rect.h < qr.size / 2)

		for (let row = 0; row < expected.modules.size; row++) {
			for (let column = 0; column < expected.modules.size; column++) {
				const cx = qr.x + (column + quiet + 0.5) * moduleSize
				const cy = qr.y + qr.size - (row + quiet + 0.5) * moduleSize
				const dark = rects.some(
					rect => cx >= rect.x && cx <= rect.x + rect.w && cy >= rect.y && cy <= rect.y + rect.h
				)
				expect(dark).toBe(Boolean(expected.modules.get(row, column)))
			}
		}
	})

	it("rejects a missing or non-image seal before drawing the card", async () => {
		const pdf = await document(1, [595, 842])
		await expect(
			renderNotarialFrame(pdf, {
				notary,
				sealImage: new Uint8Array(),
				verifyUrl: VERIFY_URL,
				totalPages: 1,
			})
		).rejects.toBeInstanceOf(NotarialRenderError)

		await expect(
			renderNotarialFrame(pdf, {
				notary,
				sealImage: Uint8Array.from([0x47, 0x49, 0x46, 0x38]),
				verifyUrl: VERIFY_URL,
				totalPages: 1,
			})
		).rejects.toThrow("Seal image must be a PNG or JPEG")

		const text = extractPdfText(Buffer.from(await pdf.save()))
		expect(text).not.toContain("Roll of Attorneys No.")
		expect(text).toContain("Body 1")
	})

	it("truncates a long name with an ellipsis", async () => {
		const pdf = await document(1, [595, 842])
		const name = `Simon Simone ${"Wellington".repeat(12)}`
		await renderNotarialFrame(pdf, {
			notary: { name, rollNumber: "29395" },
			sealImage: sealPng(),
			verifyUrl: VERIFY_URL,
			totalPages: 1,
		})
		const text = extractPdfText(Buffer.from(await pdf.save()))
		expect(text).toContain("...")
		// Truncated, not upper-cased: the reference's card prints the notary's
		// name as they wrote it.
		expect(text).not.toContain(name)
		expect(text).toContain("Simon Simone")
	})

	it("renders palette, palette-with-transparency, and grayscale seals as one image", async () => {
		for (const seal of [
			paletteSeal(false),
			paletteSeal(true),
			grayscaleSeal(),
			grayscale16Seal(),
		]) {
			const pdf = await document(1, [595, 842])
			await renderNotarialFrame(pdf, {
				notary,
				sealImage: seal,
				verifyUrl: VERIFY_URL,
				totalPages: 1,
			})
			const text = extractPdfText(Buffer.from(await pdf.save()))
			expect(text).toContain("Roll of Attorneys No. 29395")
			expect(text).toContain("Electronic Notary Public")
			expect(imageObjectCount(pdf)).toBe(3)
		}
	})

	it("crc32 matches the encoder the fixtures were written with", () => {
		const body = Buffer.concat([Buffer.from("IHDR"), Buffer.from([1, 2, 3, 4, 5])])
		let c = ~0
		for (let i = 0; i < body.length; i++) {
			c ^= body[i]!
			for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
		}
		expect(crc32(body)).toBe(~c >>> 0)
	})

	it("decodes a palette seal to its PLTE colours", () => {
		const pixels = compositedSealRgb(
			pngFile({
				width: 2,
				height: 1,
				bitDepth: 8,
				color: 3,
				interlace: 0,
				samples: [0, 1],
				palette: Buffer.from([255, 0, 0, 0, 0, 255]),
			})
		)

		expect(Array.from(pixels.rgb.subarray(0, 3))).toEqual([255, 0, 0])
		expect(Array.from(pixels.rgb.subarray(3, 6))).toEqual([0, 0, 255])
	})

	it("composites a fully transparent palette entry onto white", () => {
		const pixels = compositedSealRgb(
			pngFile({
				width: 2,
				height: 1,
				bitDepth: 8,
				color: 3,
				interlace: 0,
				samples: [0, 1],
				palette: Buffer.from([255, 0, 0, 0, 0, 255]),
				trns: Buffer.from([255, 0]),
			})
		)

		expect(Array.from(pixels.rgb.subarray(0, 3))).toEqual([255, 0, 0])
		expect(Array.from(pixels.rgb.subarray(3, 6))).toEqual([255, 255, 255])
	})

	it("rejects a flipped chunk CRC as a typed seal error", () => {
		const bytes = Buffer.from(sealPng())
		const crcByte = bytes[29]
		if (crcByte === undefined) throw new Error("PNG shorter than its first chunk CRC")
		bytes[29] = crcByte ^ 0xff
		expectSealPng(new Uint8Array(bytes), "Unsupported PNG seal: bad crc")
	})

	it("rejects a chunk whose length runs past the end", () => {
		const bytes = Buffer.from(sealPng())
		bytes.writeUInt32BE(0x00ffffff, 8)
		expectSealPng(new Uint8Array(bytes), "Unsupported PNG seal: truncated")
	})

	it("rejects an IDAT stream cut in half as a typed truncated seal", () => {
		const error = expectSealPng(cutIdatInHalf(sealPng()), "Unsupported PNG seal: truncated")
		expect((error.cause as Error).message).toContain("unexpected end of file")
		expect(error.cause).not.toBeInstanceOf(NotarialRenderError)
	})

	it("rejects an empty or oversized IHDR before allocating", () => {
		expectSealPng(ihdrPng(0, 1), "Unsupported PNG seal: invalid")
		expectSealPng(ihdrPng(1, 0), "Unsupported PNG seal: invalid")
		for (const [width, height] of [
			[100_000, 100_000],
			[4_294_967_295, 1],
			[2_147_483_647, 2_147_483_647],
			[4097, 1],
		] as const) {
			expectSealPng(
				ihdrPng(width, height),
				"Seal image is too large: each side must be 4096 pixels or less."
			)
		}
	})

	it("rejects a decompression bomb as a typed seal error", () => {
		const error = expectSealPng(
			ihdrPng(1, 1, Buffer.alloc(64, 0)),
			"Seal image could not be read: its pixel data is larger than its size allows."
		)
		expect((error.cause as { code?: string }).code).toBe("ERR_BUFFER_TOO_LARGE")
		expect(error.cause).not.toBeInstanceOf(NotarialRenderError)
	})

	it("decodes a seal and ignores a bad chunk after IEND", () => {
		const original = pngFile({
			width: 2,
			height: 1,
			bitDepth: 8,
			color: 3,
			interlace: 0,
			samples: [0, 1],
			palette: Buffer.from([255, 0, 0, 0, 0, 255]),
		})
		const expected = compositedSealRgb(original)
		const fakeBody = Buffer.concat([Buffer.from("tEXt"), Buffer.from("nope")])
		const fake = Buffer.alloc(12 + 4)
		fake.writeUInt32BE(4, 0)
		fakeBody.copy(fake, 4)
		fake.writeUInt32BE(crc32(fakeBody) ^ 0xff, 8 + 4)
		const trailing = Buffer.concat([Buffer.from(original), fake, Buffer.from("trailing-garbage")])

		const pixels = compositedSealRgb(new Uint8Array(trailing))

		expect(pixels.width).toBe(2)
		expect(pixels.height).toBe(1)
		expect(Array.from(pixels.rgb)).toEqual(Array.from(expected.rgb))
		expect(Array.from(pixels.rgb.subarray(0, 3))).toEqual([255, 0, 0])
		expect(Array.from(pixels.rgb.subarray(3, 6))).toEqual([0, 0, 255])
	})

	it("names an unsupported PNG seal instead of calling it the wrong format", async () => {
		const pdf = await document(1, [595, 842])
		await expect(
			renderNotarialFrame(pdf, {
				notary,
				sealImage: pngFile({
					width: 1,
					height: 1,
					bitDepth: 8,
					color: 0,
					interlace: 1,
					samples: [0],
				}),
				verifyUrl: VERIFY_URL,
				totalPages: 1,
			})
		).rejects.toThrow("Unsupported PNG seal: interlaced")

		await expect(
			renderNotarialFrame(pdf, {
				notary,
				sealImage: pngFile({
					width: 1,
					height: 1,
					bitDepth: 4,
					color: 2,
					interlace: 0,
					samples: [],
				}),
				verifyUrl: VERIFY_URL,
				totalPages: 1,
			})
		).rejects.toThrow("Unsupported PNG seal: bit depth 4")
	})

	it("fits a 200 by 300 page and refuses 120 by 160", async () => {
		const assets = loadNotarialAssets()
		const logos = {
			left: pngSize(assets.notarioPhLogo),
			right: pngSize(assets.quanbyLegalLogo),
		}
		const fitted = layoutNotarialFrame(200, 300, logos.left, logos.right)
		expect(fitted.scale).toBe(MIN_FRAME_SCALE)
		expect(fitted.leftLogo.x).toBeGreaterThanOrEqual(fitted.margin - 0.05)
		expect(fitted.leftLogo.x + fitted.leftLogo.width).toBeLessThanOrEqual(fitted.rightLogo.x + 0.05)
		expect(fitted.rightLogo.x + fitted.rightLogo.width).toBeLessThanOrEqual(
			200 - fitted.margin + 0.05
		)
		expect(fitted.card.x).toBeGreaterThanOrEqual(fitted.margin - 0.05)
		expect(fitted.card.x + fitted.card.width).toBeLessThanOrEqual(200 - fitted.margin + 0.05)
		expect(fitted.card.y).toBeGreaterThan(fitted.footerBaseline)
		const pdf = await framed(1, [200, 300])
		expect(extractPdfText(Buffer.from(await pdf.save()))).toContain("Page 1 of 1")

		const a4 = layoutNotarialFrame(A4_PAGE_WIDTH, A4_PAGE_HEIGHT, logos.left, logos.right)
		expect(a4.scale).toBe(1)
		expect(a4.margin).toBe(FRAME_MARGIN)
		expect(a4.leftLogo.x).toBe(FRAME_MARGIN)
		expect(a4.leftLogo.height).toBe(LOGO_HEIGHT)
		expect(a4.card).toMatchObject({
			x: A4_PAGE_WIDTH - FRAME_MARGIN - SEAL_CARD_WIDTH,
			y: 28,
			width: SEAL_CARD_WIDTH,
			height: SEAL_CARD_HEIGHT,
		})

		await expect(framed(1, [120, 160])).rejects.toThrow(
			"Notarial frame does not fit a 120 x 160 pt page"
		)
	})
})
