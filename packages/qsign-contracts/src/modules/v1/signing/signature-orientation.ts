/**
 * Auto-rotate a vertical signature so it lies horizontally inside a horizontal plotted
 * signature field (stg2, Dec 19 2026).
 *
 * Shared by the signing/plotting preview (@repo/signing-ui) and the sealed-PDF merge
 * (@repo/notarial-pdf), so both draw the same orientation with no stored flag and no
 * database change — signatures saved before this change are handled the same way.
 *
 * The rule looks at the INK, not the image size: a drawn signature is saved as the whole
 * pad canvas, so a vertical signature drawn on a wide pad still has a wide image.
 *
 * Pure TypeScript: PNG is decoded with the standard DecompressionStream (browsers and
 * Node 18+), so no image library is added to either bundle.
 */

export type InkBox = { width: number; height: number }

/** Alpha at or below this is treated as empty (stray anti-aliasing / compression noise). */
const ALPHA_INK_MIN = 16
/** An opaque pixel whose darkest channel is above this counts as near-white paper. */
const NEAR_WHITE_MIN = 235
/** Below this share of transparent pixels the image is treated as opaque (paper background). */
const TRANSPARENT_SHARE_MIN = 0.02
/** Portrait only when the ink is clearly taller than wide. */
export const VERTICAL_INK_RATIO = 1.15
/** Clockwise quarter turn equal to 90° counter-clockwise. */
export const AUTO_ROTATION_CCW_90 = 270 as const

type Raster = { width: number; height: number; data: Uint8ClampedArray | Uint8Array }

function base64ToBytes(base64: string): Uint8Array | null {
	try {
		const binary = atob(base64)
		const bytes = new Uint8Array(binary.length)
		for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
		return bytes
	} catch {
		return null
	}
}

async function inflateZlib(data: Uint8Array): Promise<Uint8Array> {
	const source = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(data)
			controller.close()
		},
	})
	const stream = source.pipeThrough(new DecompressionStream("deflate"))
	return new Uint8Array(await new Response(stream).arrayBuffer())
}

function paeth(a: number, b: number, c: number): number {
	const p = a + b - c
	const pa = Math.abs(p - a)
	const pb = Math.abs(p - b)
	const pc = Math.abs(p - c)
	if (pa <= pb && pa <= pc) return a
	if (pb <= pc) return b
	return c
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]

/** Decode a non-interlaced PNG (bit depth 1/2/4/8/16, colour types 0/2/3/4/6) to RGBA. */
export async function decodePngToRgba(bytes: Uint8Array): Promise<Raster | null> {
	if (bytes.length < 8 || !PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return null
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	let offset = 8
	let width = 0
	let height = 0
	let bitDepth = 0
	let colorType = 0
	let interlace = 0
	let palette: Uint8Array | null = null
	let transparency: Uint8Array | null = null
	const idat: Uint8Array[] = []
	while (offset + 8 <= bytes.length) {
		const length = view.getUint32(offset)
		const type = String.fromCharCode(
			bytes[offset + 4]!,
			bytes[offset + 5]!,
			bytes[offset + 6]!,
			bytes[offset + 7]!
		)
		const start = offset + 8
		if (start + length > bytes.length) return null
		if (type === "IHDR") {
			width = view.getUint32(start)
			height = view.getUint32(start + 4)
			bitDepth = bytes[start + 8]!
			colorType = bytes[start + 9]!
			interlace = bytes[start + 12]!
		} else if (type === "PLTE") {
			palette = bytes.subarray(start, start + length)
		} else if (type === "tRNS") {
			transparency = bytes.subarray(start, start + length)
		} else if (type === "IDAT") {
			idat.push(bytes.subarray(start, start + length))
		} else if (type === "IEND") {
			break
		}
		offset = start + length + 4
	}
	if (!width || !height || interlace !== 0) return null
	// Guard against absurd rasters (signature images are capped well below this).
	if (width * height > 40_000_000) return null
	const channels =
		colorType === 0
			? 1
			: colorType === 2
				? 3
				: colorType === 3
					? 1
					: colorType === 4
						? 2
						: colorType === 6
							? 4
							: 0
	if (!channels) return null
	if (![1, 2, 4, 8, 16].includes(bitDepth)) return null
	if (bitDepth < 8 && colorType !== 0 && colorType !== 3) return null
	if (bitDepth === 16 && colorType === 3) return null

	let compressed: Uint8Array
	if (idat.length === 1) {
		compressed = idat[0]!
	} else {
		const total = idat.reduce((n, part) => n + part.length, 0)
		compressed = new Uint8Array(total)
		let at = 0
		for (const part of idat) {
			compressed.set(part, at)
			at += part.length
		}
	}
	let raw: Uint8Array
	try {
		raw = await inflateZlib(compressed)
	} catch {
		return null
	}

	const bitsPerPixel = channels * bitDepth
	const bytesPerPixel = Math.max(1, Math.ceil(bitsPerPixel / 8))
	const rowBytes = Math.ceil((width * bitsPerPixel) / 8)
	if (raw.length < (rowBytes + 1) * height) return null

	const lines = new Uint8Array(rowBytes * height)
	for (let y = 0; y < height; y++) {
		const filter = raw[y * (rowBytes + 1)]!
		const src = y * (rowBytes + 1) + 1
		const dst = y * rowBytes
		const up = dst - rowBytes
		for (let x = 0; x < rowBytes; x++) {
			const value = raw[src + x]!
			const left = x >= bytesPerPixel ? lines[dst + x - bytesPerPixel]! : 0
			const above = y > 0 ? lines[up + x]! : 0
			const upLeft = y > 0 && x >= bytesPerPixel ? lines[up + x - bytesPerPixel]! : 0
			let out: number
			switch (filter) {
				case 0:
					out = value
					break
				case 1:
					out = value + left
					break
				case 2:
					out = value + above
					break
				case 3:
					out = value + ((left + above) >> 1)
					break
				case 4:
					out = value + paeth(left, above, upLeft)
					break
				default:
					return null
			}
			lines[dst + x] = out & 0xff
		}
	}

	const maxSample = (1 << bitDepth) - 1
	const sampleAt = (row: number, index: number): number => {
		if (bitDepth === 8) return lines[row + index]!
		if (bitDepth === 16) return lines[row + index * 2]! // high byte
		const bit = index * bitDepth
		const byte = lines[row + (bit >> 3)]!
		return (byte >> (8 - bitDepth - (bit & 7))) & maxSample
	}
	const to8 = (v: number) => (bitDepth >= 8 ? v : Math.round((v * 255) / maxSample))

	const out = new Uint8ClampedArray(width * height * 4)
	for (let y = 0; y < height; y++) {
		const row = y * rowBytes
		for (let x = 0; x < width; x++) {
			const o = (y * width + x) * 4
			const s = x * channels
			if (colorType === 0) {
				const rawSample = sampleAt(row, s)
				const g = to8(rawSample)
				out[o] = out[o + 1] = out[o + 2] = g
				out[o + 3] =
					transparency &&
					transparency.length >= 2 &&
					((transparency[0]! << 8) | transparency[1]!) === rawSample
						? 0
						: 255
			} else if (colorType === 4) {
				const g = to8(sampleAt(row, s))
				out[o] = out[o + 1] = out[o + 2] = g
				out[o + 3] = to8(sampleAt(row, s + 1))
			} else if (colorType === 2) {
				const r = sampleAt(row, s)
				const g = sampleAt(row, s + 1)
				const b = sampleAt(row, s + 2)
				out[o] = to8(r)
				out[o + 1] = to8(g)
				out[o + 2] = to8(b)
				out[o + 3] =
					transparency &&
					transparency.length >= 6 &&
					((transparency[0]! << 8) | transparency[1]!) === r &&
					((transparency[2]! << 8) | transparency[3]!) === g &&
					((transparency[4]! << 8) | transparency[5]!) === b
						? 0
						: 255
			} else if (colorType === 3) {
				const idx = sampleAt(row, s)
				if (!palette || idx * 3 + 2 >= palette.length) return null
				out[o] = palette[idx * 3]!
				out[o + 1] = palette[idx * 3 + 1]!
				out[o + 2] = palette[idx * 3 + 2]!
				out[o + 3] = transparency && idx < transparency.length ? transparency[idx]! : 255
			} else {
				out[o] = to8(sampleAt(row, s))
				out[o + 1] = to8(sampleAt(row, s + 1))
				out[o + 2] = to8(sampleAt(row, s + 2))
				out[o + 3] = to8(sampleAt(row, s + 3))
			}
		}
	}
	return { width, height, data: out }
}

/**
 * Bounding box of the ink.
 *
 * - Image with a transparent background (drawn marks, background-removed uploads): ink is
 *   every pixel that is not (near) transparent.
 * - Opaque image (a "keep original" photo/scan on paper): ink is every pixel that is not
 *   near-white.
 */
export function inkBoxFromRgba(raster: Raster): InkBox | null {
	const { width, height, data } = raster
	const total = width * height
	if (total < 1) return null
	let transparent = 0
	for (let p = 0; p < total; p++) if (data[p * 4 + 3]! <= ALPHA_INK_MIN) transparent++
	const useAlpha = transparent / total >= TRANSPARENT_SHARE_MIN
	let minX = width
	let minY = height
	let maxX = -1
	let maxY = -1
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const o = (y * width + x) * 4
			const a = data[o + 3]!
			let ink: boolean
			if (useAlpha) {
				ink = a > ALPHA_INK_MIN
			} else {
				ink = a > ALPHA_INK_MIN && Math.min(data[o]!, data[o + 1]!, data[o + 2]!) <= NEAR_WHITE_MIN
			}
			if (!ink) continue
			if (x < minX) minX = x
			if (x > maxX) maxX = x
			if (y < minY) minY = y
			if (y > maxY) maxY = y
		}
	}
	if (maxX < 0) return null
	return { width: maxX - minX + 1, height: maxY - minY + 1 }
}

const inkBoxCache = new Map<string, Promise<InkBox | null>>()

/** Ink box of a PNG (or JPEG, in the browser) signature data URL. Null when it cannot be read. */
export function signatureInkBox(dataUrl: string): Promise<InkBox | null> {
	const cached = inkBoxCache.get(dataUrl)
	if (cached) return cached
	const job = computeInkBox(dataUrl).catch(() => null)
	if (inkBoxCache.size > 200) inkBoxCache.clear()
	inkBoxCache.set(dataUrl, job)
	return job
}

async function computeInkBox(dataUrl: string): Promise<InkBox | null> {
	const match = /^data:(image\/(?:png|jpeg|jpg));base64,(.+)$/s.exec(dataUrl)
	if (!match) return null
	const bytes = base64ToBytes(match[2]!)
	if (!bytes) return null
	const isPng = PNG_SIGNATURE.every((b, i) => bytes[i] === b)
	if (isPng) {
		const raster = await decodePngToRgba(bytes)
		return raster ? inkBoxFromRgba(raster) : null
	}
	// JPEG: only decoded in the browser. Every saved qsign mark is a canvas PNG; an image
	// that cannot be read simply keeps its stored orientation on both sides.
	if (
		typeof (globalThis as { document?: unknown }).document !== "undefined" &&
		typeof (globalThis as { Image?: unknown }).Image !== "undefined"
	) {
		const raster = await rasterizeInBrowser(dataUrl)
		return raster ? inkBoxFromRgba(raster) : null
	}
	return null
}

function rasterizeInBrowser(src: string): Promise<Raster | null> {
	// Browser-only path, reached only when `document` exists; typed loosely so this package
	// still compiles without the DOM library.
	const g = globalThis as unknown as {
		Image: new () => {
			onload: (() => void) | null
			onerror: (() => void) | null
			src: string
			naturalWidth: number
			naturalHeight: number
		}
		document: {
			createElement: (tag: "canvas") => {
				width: number
				height: number
				getContext: (
					kind: "2d",
					opts?: { willReadFrequently?: boolean }
				) => {
					drawImage: (img: unknown, x: number, y: number) => void
					getImageData: (
						x: number,
						y: number,
						w: number,
						h: number
					) => { width: number; height: number; data: Uint8ClampedArray }
				} | null
			}
		}
	}
	return new Promise(resolve => {
		const image = new g.Image()
		image.onload = () => {
			try {
				const canvas = g.document.createElement("canvas")
				canvas.width = image.naturalWidth
				canvas.height = image.naturalHeight
				const ctx = canvas.getContext("2d", { willReadFrequently: true })
				if (!ctx || !canvas.width || !canvas.height) return resolve(null)
				ctx.drawImage(image, 0, 0)
				const d = ctx.getImageData(0, 0, canvas.width, canvas.height)
				resolve({ width: d.width, height: d.height, data: d.data })
			} catch {
				resolve(null)
			}
		}
		image.onerror = () => resolve(null)
		image.src = src
	})
}

export function inkIsVertical(ink: InkBox | null | undefined): boolean {
	return Boolean(ink && ink.width > 0 && ink.height > ink.width * VERTICAL_INK_RATIO)
}

export type AutoRotationField = {
	/** UI type ("SIGNATURE") or stored type ("signature"). */
	type: string
	rotation?: number | null
	width: number
	height: number
	signatureType?: string | null
}

/**
 * Extra clockwise rotation (0 or 270) that lays a vertical signature horizontally inside a
 * horizontal plotted signature field. 270° clockwise is 90° counter-clockwise.
 *
 * Never for initials or typed text, never for sideways fields (rotation 90/270, including the
 * Contract Affecting Land margin fields), never for fields taller than wide.
 */
export function signatureAutoRotation(
	field: AutoRotationField,
	ink: InkBox | null | undefined
): 0 | 270 {
	if (String(field.type).toUpperCase() !== "SIGNATURE") return 0
	if (field.signatureType === "typed") return 0
	const rotation = field.rotation ?? 0
	if (rotation !== 0 && rotation !== 180) return 0
	if (!(field.width > field.height)) return 0
	return inkIsVertical(ink) ? AUTO_ROTATION_CCW_90 : 0
}

/** The rotation the preview and the sealed PDF both draw: the field's own plus the auto turn. */
export function effectiveSignatureRotation(
	fieldRotation: number | null | undefined,
	autoRotation: 0 | 270
): 0 | 90 | 180 | 270 {
	const base =
		fieldRotation === 90 || fieldRotation === 180 || fieldRotation === 270 ? fieldRotation : 0
	return ((base + autoRotation) % 360) as 0 | 90 | 180 | 270
}
