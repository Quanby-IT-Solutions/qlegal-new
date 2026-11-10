/**
 * AD4 — rotated signature fields in the final PDF, checked geometrically.
 *
 * "Golden" here is the geometry, read back out of the merged PDF itself: the
 * content stream's `cm` operators are multiplied up to the image's `Do`, and
 * the image's unit square is mapped onto the page. That is exactly where a PDF
 * viewer paints the signature, so these tests fail on any rotation, anchor or
 * y-flip mistake — unlike asserting on the arithmetic we used to compute it.
 *
 * Every field is asymmetric (wide, off-centre, near the top) so a wrong
 * corner, a wrong swap of width/height or a missing y-flip cannot coincide
 * with the right answer by symmetry.
 */

import {
	decodePDFRawStream,
	PDFArray,
	PDFDocument,
	rgb,
	StandardFonts,
	type PDFRawStream,
} from "pdf-lib"

import {
	mergeSignatures,
	rotatedPlacement,
	type FieldRotation,
	type SignatureToMerge,
} from "./merge-signatures.js"
import { extractPdfText } from "./testing/pdf-text.js"

const PAGE = { width: 595.28, height: 841.89 }
/** A 1×1 PNG. The image's pixels do not matter; where it is painted does. */
const PNG_DATA_URL =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=="

/** Stored geometry: top-left origin, PDF points. */
const BOX = { x: 72, y: 120, width: 180, height: 48 }

async function samplePdf(): Promise<Buffer> {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	pdf
		.addPage([PAGE.width, PAGE.height])
		.drawText("Body", { x: 50, y: 700, size: 12, font, color: rgb(0, 0, 0) })
	return Buffer.from(await pdf.save())
}

function field(overrides: Partial<SignatureToMerge> = {}): SignatureToMerge {
	return {
		id: "field-1",
		signatureValue: PNG_DATA_URL,
		signatureType: "drawn",
		...BOX,
		pageNumber: 1,
		...overrides,
	}
}

type Matrix = [number, number, number, number, number, number]
const multiply = (m: Matrix, n: Matrix): Matrix => [
	m[0] * n[0] + m[1] * n[2],
	m[0] * n[1] + m[1] * n[3],
	m[2] * n[0] + m[3] * n[2],
	m[2] * n[1] + m[3] * n[3],
	m[4] * n[0] + m[5] * n[2] + n[4],
	m[4] * n[1] + m[5] * n[3] + n[5],
]
const apply = (m: Matrix, x: number, y: number) => ({
	x: m[0] * x + m[2] * y + m[4],
	y: m[1] * x + m[3] * y + m[5],
})

/** The page's decoded content-stream text, all streams concatenated. */
async function pageContent(bytes: Uint8Array): Promise<string> {
	const pdf = await PDFDocument.load(bytes)
	const contents = pdf.getPage(0).node.Contents()
	const streams =
		contents instanceof PDFArray
			? contents.asArray().map(ref => pdf.context.lookup(ref))
			: [contents]
	return streams
		.map(stream =>
			Buffer.from(decodePDFRawStream(stream as PDFRawStream).decode()).toString("latin1")
		)
		.join("\n")
}

/** CTM in force at each image `Do`, honouring q/Q nesting. */
function imageTransforms(content: string): Matrix[] {
	const tokens = content.split(/\s+/).filter(Boolean)
	const stack: Matrix[] = []
	let ctm: Matrix = [1, 0, 0, 1, 0, 0]
	const operands: string[] = []
	const found: Matrix[] = []
	for (const token of tokens) {
		if (token === "q") stack.push(ctm)
		else if (token === "Q") ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0]
		else if (token === "cm") {
			const m = operands.slice(-6).map(Number) as Matrix
			ctm = multiply(m, ctm)
		} else if (token === "Do") found.push(ctm)
		if (/^-?[\d.]+(e-?\d+)?$/i.test(token)) operands.push(token)
		else if (!token.startsWith("/")) operands.length = 0
	}
	return found
}

/** Where the merged signature image lands, read from the PDF itself. */
async function paintedImage(rotation: FieldRotation | undefined) {
	const result = await mergeSignatures(await samplePdf(), [field({ rotation })])
	expect(result.merged).toBe(1)
	const [ctm] = imageTransforms(await pageContent(result.bytes))
	expect(ctm).toBeDefined()
	const corners = [apply(ctm!, 0, 0), apply(ctm!, 1, 0), apply(ctm!, 0, 1), apply(ctm!, 1, 1)]
	const xs = corners.map(c => c.x)
	const ys = corners.map(c => c.y)
	return {
		bounds: {
			left: Math.min(...xs),
			right: Math.max(...xs),
			bottom: Math.min(...ys),
			top: Math.max(...ys),
		},
		// The direction the image's own left→right runs on the page.
		reading: { x: corners[1]!.x - corners[0]!.x, y: corners[1]!.y - corners[0]!.y },
		// Where the image's own bottom-left corner landed.
		origin: corners[0]!,
	}
}

/** The field box in PDF (bottom-left origin) coordinates. */
const EXPECTED = {
	left: BOX.x,
	right: BOX.x + BOX.width,
	bottom: PAGE.height - BOX.y - BOX.height,
	top: PAGE.height - BOX.y,
}

function expectClose(actual: Record<string, number>, expected: Record<string, number>) {
	for (const key of Object.keys(expected)) expect(actual[key]).toBeCloseTo(expected[key]!, 3)
}

describe("rotated signature fields in the merged PDF (AD4)", () => {
	it.each([
		// rotation, reading direction on the page, image bottom-left lands at
		[0, { x: 1, y: 0 }, { x: EXPECTED.left, y: EXPECTED.bottom }],
		[90, { x: 0, y: -1 }, { x: EXPECTED.left, y: EXPECTED.top }],
		[180, { x: -1, y: 0 }, { x: EXPECTED.right, y: EXPECTED.top }],
		[270, { x: 0, y: 1 }, { x: EXPECTED.right, y: EXPECTED.bottom }],
	] as const)(
		"%i°: fills exactly the field box, turned clockwise, anchored at the right corner",
		async (rotation, direction, origin) => {
			const painted = await paintedImage(rotation)

			// The painted image covers the field box exactly — no overflow, no
			// shift, width/height swapped where the content is sideways.
			expectClose(painted.bounds, EXPECTED)
			// It reads in the rotated direction (clockwise on screen = the image's
			// x-axis turning from +x to -y for 90°)…
			const length = Math.hypot(painted.reading.x, painted.reading.y)
			expect(painted.reading.x / length).toBeCloseTo(direction.x, 6)
			expect(painted.reading.y / length).toBeCloseTo(direction.y, 6)
			// …and its own bottom-left is at the corner the table in
			// rotatedPlacement documents.
			expectClose(painted.origin, origin)
		}
	)

	it("an upright field paints exactly as before (rotation 0 = absent = the pre-AD4 call)", async () => {
		const absent = await paintedImage(undefined)
		const zero = await paintedImage(0)
		expect(zero).toEqual(absent)

		// And it is the plain, unrotated matrix the old code always produced.
		const result = await mergeSignatures(await samplePdf(), [field()])
		const [ctm] = imageTransforms(await pageContent(result.bytes))
		expect(ctm![1]).toBeCloseTo(0, 9)
		expect(ctm![2]).toBeCloseTo(0, 9)
		expect(ctm![0]).toBeCloseTo(BOX.width, 6)
		expect(ctm![3]).toBeCloseTo(BOX.height, 6)
	})

	it("produces the same content stream for rotation 0 as for an unrotated field", async () => {
		const withZero = await pageContent(
			(await mergeSignatures(await samplePdf(), [field({ rotation: 0 })])).bytes
		)
		const without = await pageContent((await mergeSignatures(await samplePdf(), [field()])).bytes)
		expect(withZero).toBe(without)
	})

	it.each([90, 180, 270] as const)(
		"draws a typed signature rotated %i°, inside the box",
		async rotation => {
			const result = await mergeSignatures(await samplePdf(), [
				field({ signatureType: "typed", signatureValue: "Juan Dela Cruz", rotation }),
			])
			expect(result.merged).toBe(1)
			expect(extractPdfText(result.bytes)).toContain("Juan Dela Cruz")

			// The LAST text matrix (Tm) is the signature's (the first is the page's
			// own body text); it starts inside the field box and is rotated.
			const content = await pageContent(result.bytes)
			const tm = [
				...content.matchAll(
					/([-\d.e]+) ([-\d.e]+) ([-\d.e]+) ([-\d.e]+) ([-\d.e]+) ([-\d.e]+) Tm/g
				),
			].at(-1)
			expect(tm).not.toBeNull()
			const [a, b, , , e, f] = tm!.slice(1).map(Number) as number[]
			expect(e!).toBeGreaterThanOrEqual(EXPECTED.left - 0.01)
			expect(e!).toBeLessThanOrEqual(EXPECTED.right + 0.01)
			expect(f!).toBeGreaterThanOrEqual(EXPECTED.bottom - 0.01)
			expect(f!).toBeLessThanOrEqual(EXPECTED.top + 0.01)
			const angle = Math.round((Math.atan2(b!, a!) * 180) / Math.PI)
			expect(((angle % 360) + 360) % 360).toBe((360 - rotation) % 360)
		}
	)
})

describe("rotatedPlacement", () => {
	it("swaps the content's width and height only for sideways rotations", () => {
		expect(rotatedPlacement(BOX, PAGE.height, 0)).toMatchObject({
			width: 180,
			height: 48,
			rotateDegrees: 0,
		})
		expect(rotatedPlacement(BOX, PAGE.height, 90)).toMatchObject({
			width: 48,
			height: 180,
			rotateDegrees: -90,
		})
		expect(rotatedPlacement(BOX, PAGE.height, 180)).toMatchObject({
			width: 180,
			height: 48,
			rotateDegrees: -180,
		})
		expect(rotatedPlacement(BOX, PAGE.height, 270)).toMatchObject({
			width: 48,
			height: 180,
			rotateDegrees: -270,
		})
	})
})
