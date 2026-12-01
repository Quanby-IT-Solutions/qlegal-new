import { MAX_SIGNATURE_DATA_URL_LENGTH } from "@repo/qsign-contracts/signature-value"

/** Matches the existing SignaturePad upload cap. */
export const SIGNATURE_UPLOAD_MAX_BYTES = 5 * 1024 * 1024

/** Longest edge used while keying, so a huge photo is not processed at full resolution. */
export const SIGNATURE_PROCESS_MAX_EDGE = 2000

/** Longest edge of the PNG we store and stamp, after cropping to ink. */
export const SIGNATURE_STORED_MAX_EDGE = 800

/** Default contrast needed to treat a pixel as ink. Same starting point as the ENB keyer. */
export const DEFAULT_INK_CONTRAST_THRESHOLD = 14

export const MIN_INK_CONTRAST_THRESHOLD = 6

export const MAX_INK_CONTRAST_THRESHOLD = 40

/** How quickly soft-alpha ramps once a pixel clears the contrast threshold. */
export const SOFT_ALPHA_SCALE = 8

const INK_PADDING = 8
const MIN_INK_PIXELS = 32
const MIN_STORED_EDGE = 64

export type PixelImage = {
	data: Uint8ClampedArray
	width: number
	height: number
}

export type PreparedSignatureUpload = {
	/** Raster capped to {@link SIGNATURE_PROCESS_MAX_EDGE}, used to re-key when the slider moves. */
	source: PixelImage
	/** Resized and re-encoded, background left as-is. */
	originalDataUrl: string
	/** Cropped, keyed to a transparent PNG, then resized. Null when no ink was found. */
	processedDataUrl: string | null
}

function luminance(r: number, g: number, b: number): number {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function clampByte(value: number): number {
	return Math.max(0, Math.min(255, Math.round(value)))
}

function clonePixels(image: PixelImage): PixelImage {
	return {
		data: new Uint8ClampedArray(image.data),
		width: image.width,
		height: image.height,
	}
}

function toImageData(image: PixelImage): ImageData {
	// Copy onto a fresh ArrayBuffer so the ImageData constructor's typings accept it.
	const data = new Uint8ClampedArray(image.data)
	if (typeof ImageData === "function") {
		return new ImageData(data, image.width, image.height)
	}
	return { ...image, data } as ImageData
}

/**
 * Average RGB of the edge pixels, used as the paper/photo background estimate.
 * Same sampling as the ENB normalizer, so photos of signatures on paper key cleanly.
 */
export function sampleBackgroundRgb(
	data: Uint8ClampedArray,
	width: number,
	height: number
): [number, number, number] {
	const samples: Array<[number, number, number]> = []
	const add = (x: number, y: number) => {
		const i = (y * width + x) * 4
		samples.push([data[i] ?? 255, data[i + 1] ?? 255, data[i + 2] ?? 255])
	}

	for (let x = 0; x < width; x++) {
		add(x, 0)
		if (height > 1) add(x, height - 1)
	}
	for (let y = 1; y < height - 1; y++) {
		add(0, y)
		if (width > 1) add(width - 1, y)
	}

	if (samples.length === 0) return [255, 255, 255]

	let rSum = 0
	let gSum = 0
	let bSum = 0
	for (const [r, g, b] of samples) {
		rSum += r
		gSum += g
		bSum += b
	}
	const n = samples.length
	return [rSum / n, gSum / n, bSum / n]
}

function pixelContrast(
	data: Uint8ClampedArray,
	index: number,
	bgLum: number,
	isDarkBackground: boolean
): number {
	const r = data[index] ?? 255
	const g = data[index + 1] ?? 255
	const b = data[index + 2] ?? 255
	const lum = luminance(r, g, b)
	return isDarkBackground ? lum - bgLum : bgLum - lum
}

function pixelIsInk(
	data: Uint8ClampedArray,
	index: number,
	bgLum: number,
	isDarkBackground: boolean,
	threshold: number
): boolean {
	const alpha = data[index + 3] ?? 0
	if (alpha < 40) return false
	const contrast = pixelContrast(data, index, bgLum, isDarkBackground)
	const r = data[index] ?? 255
	const g = data[index + 1] ?? 255
	const b = data[index + 2] ?? 255
	return contrast >= threshold || r + g + b < 720
}

export function imageHasVisibleInk(image: PixelImage, threshold: number, minPixels = MIN_INK_PIXELS): boolean {
	const { data, width, height } = image
	const bg = sampleBackgroundRgb(data, width, height)
	const bgLum = luminance(bg[0], bg[1], bg[2])
	const isDarkBackground = bgLum < 140
	let count = 0
	for (let i = 0; i < data.length; i += 4) {
		if (!pixelIsInk(data, i, bgLum, isDarkBackground, threshold)) continue
		count++
		if (count >= minPixels) return true
	}
	return false
}

export type InkBounds = { x: number; y: number; width: number; height: number }

export function inkBounds(image: PixelImage, threshold: number, padding = INK_PADDING): InkBounds | null {
	const { data, width, height } = image
	const bg = sampleBackgroundRgb(data, width, height)
	const bgLum = luminance(bg[0], bg[1], bg[2])
	const isDarkBackground = bgLum < 140
	let minX = width
	let minY = height
	let maxX = -1
	let maxY = -1

	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			if (!pixelIsInk(data, (y * width + x) * 4, bgLum, isDarkBackground, threshold)) continue
			if (x < minX) minX = x
			if (y < minY) minY = y
			if (x > maxX) maxX = x
			if (y > maxY) maxY = y
		}
	}
	if (maxX < 0) return null

	const x = Math.max(0, minX - padding)
	const y = Math.max(0, minY - padding)
	const right = Math.min(width - 1, maxX + padding)
	const bottom = Math.min(height - 1, maxY + padding)
	return { x, y, width: right - x + 1, height: bottom - y + 1 }
}

export function cropImageData(image: PixelImage, bounds: InkBounds): PixelImage {
	const data = new Uint8ClampedArray(bounds.width * bounds.height * 4)
	for (let y = 0; y < bounds.height; y++) {
		const srcStart = ((bounds.y + y) * image.width + bounds.x) * 4
		data.set(image.data.subarray(srcStart, srcStart + bounds.width * 4), y * bounds.width * 4)
	}
	return { data, width: bounds.width, height: bounds.height }
}

/**
 * Turn near-background pixels fully transparent and give remaining ink a soft
 * alpha edge. Ink RGB is de-blended against the sampled background so paper
 * colour does not leave a halo, and the original ink colour is kept.
 */
export function keyBackgroundToAlpha(image: PixelImage, threshold: number): PixelImage {
	const out = clonePixels(image)
	const { data, width, height } = out
	const bg = sampleBackgroundRgb(data, width, height)
	const bgLum = luminance(bg[0], bg[1], bg[2])
	const isDarkBackground = bgLum < 140
	const [bgR, bgG, bgB] = bg

	for (let i = 0; i < data.length; i += 4) {
		const srcAlpha = data[i + 3] ?? 0
		if (srcAlpha < 16) {
			data[i] = 0
			data[i + 1] = 0
			data[i + 2] = 0
			data[i + 3] = 0
			continue
		}

		const contrast = pixelContrast(data, i, bgLum, isDarkBackground)
		if (contrast < threshold) {
			data[i] = 0
			data[i + 1] = 0
			data[i + 2] = 0
			data[i + 3] = 0
			continue
		}

		const alpha = Math.min(255, Math.round((contrast - threshold) * SOFT_ALPHA_SCALE))
		const a = Math.max(alpha, 1) / 255
		const r = data[i] ?? 0
		const g = data[i + 1] ?? 0
		const b = data[i + 2] ?? 0
		data[i] = clampByte((r - (1 - a) * bgR) / a)
		data[i + 1] = clampByte((g - (1 - a) * bgG) / a)
		data[i + 2] = clampByte((b - (1 - a) * bgB) / a)
		data[i + 3] = alpha
	}

	return out
}

function get2dContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
	const context = canvas.getContext("2d", { willReadFrequently: true })
	if (!context) throw new Error("Could not read that signature image.")
	return context
}

function scalePixelImage(image: PixelImage, maxEdge: number): PixelImage {
	const longest = Math.max(image.width, image.height)
	if (longest <= maxEdge || longest < 1) return image
	const scale = maxEdge / longest
	const width = Math.max(1, Math.round(image.width * scale))
	const height = Math.max(1, Math.round(image.height * scale))
	const source = document.createElement("canvas")
	source.width = image.width
	source.height = image.height
	const sourceCtx = get2dContext(source)
	sourceCtx.putImageData(toImageData(image), 0, 0)

	const dest = document.createElement("canvas")
	dest.width = width
	dest.height = height
	const destCtx = get2dContext(dest)
	destCtx.clearRect(0, 0, width, height)
	destCtx.drawImage(source, 0, 0, width, height)
	const next = destCtx.getImageData(0, 0, width, height)
	return { data: next.data, width: next.width, height: next.height }
}

function imageToPngDataUrl(image: PixelImage): string {
	const canvas = document.createElement("canvas")
	canvas.width = image.width
	canvas.height = image.height
	const context = get2dContext(canvas)
	context.clearRect(0, 0, image.width, image.height)
	context.putImageData(toImageData(image), 0, 0)
	return canvas.toDataURL("image/png")
}

/**
 * Encode a transparent PNG, shrinking the longest side until the data URL
 * fits the contract limit (or a floor size).
 */
export function encodeTransparentPng(
	image: PixelImage,
	options: { maxEdge?: number; maxDataUrlLength?: number } = {}
): string {
	const maxDataUrlLength = options.maxDataUrlLength ?? MAX_SIGNATURE_DATA_URL_LENGTH
	let maxEdge = options.maxEdge ?? SIGNATURE_STORED_MAX_EDGE
	let current = scalePixelImage(image, maxEdge)
	let dataUrl = imageToPngDataUrl(current)
	while (dataUrl.length > maxDataUrlLength && maxEdge > MIN_STORED_EDGE) {
		maxEdge = Math.max(MIN_STORED_EDGE, Math.floor(maxEdge * 0.8))
		current = scalePixelImage(image, maxEdge)
		dataUrl = imageToPngDataUrl(current)
	}
	if (dataUrl.length > maxDataUrlLength) {
		throw new Error("That signature image is too large. Try a smaller or more tightly cropped file.")
	}
	if (!dataUrl.startsWith("data:image/png;base64,")) {
		throw new Error("Could not read that signature image.")
	}
	return dataUrl
}

/**
 * After keying, ink is already in the alpha channel. Contrast sampling would
 * see transparent edges as black and miss dark ink, so crop and presence
 * checks use alpha here.
 */
export function imageHasVisibleAlpha(image: PixelImage, minPixels = MIN_INK_PIXELS): boolean {
	let count = 0
	for (let i = 3; i < image.data.length; i += 4) {
		if ((image.data[i] ?? 0) === 0) continue
		count++
		if (count >= minPixels) return true
	}
	return false
}

export function alphaBounds(image: PixelImage, padding = INK_PADDING): InkBounds | null {
	const { data, width, height } = image
	let minX = width
	let minY = height
	let maxX = -1
	let maxY = -1
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			if ((data[(y * width + x) * 4 + 3] ?? 0) === 0) continue
			if (x < minX) minX = x
			if (y < minY) minY = y
			if (x > maxX) maxX = x
			if (y > maxY) maxY = y
		}
	}
	if (maxX < 0) return null
	const x = Math.max(0, minX - padding)
	const y = Math.max(0, minY - padding)
	const right = Math.min(width - 1, maxX + padding)
	const bottom = Math.min(height - 1, maxY + padding)
	return { x, y, width: right - x + 1, height: bottom - y + 1 }
}

export function renderProcessedSignature(source: PixelImage, threshold: number): string {
	const keyed = keyBackgroundToAlpha(source, threshold)
	if (!imageHasVisibleAlpha(keyed)) {
		throw new Error("No signature was found in that image.")
	}
	const bounds = alphaBounds(keyed)
	const cropped = bounds ? cropImageData(keyed, bounds) : keyed
	return encodeTransparentPng(cropped)
}

export function renderOriginalSignature(source: PixelImage): string {
	return encodeTransparentPng(source)
}

export function isAllowedSignatureImageFile(file: File): boolean {
	const type = file.type.toLowerCase()
	if (type === "image/png" || type === "image/jpeg" || type === "image/jpg") return true
	return /\.(png|jpe?g)$/i.test(file.name)
}

export function isHeicSignatureFile(file: File): boolean {
	const type = file.type.toLowerCase()
	return type === "image/heic" || type === "image/heif" || /\.heic$/i.test(file.name)
}

export class SignatureUploadError extends Error {
	readonly code: "TYPE" | "SIZE" | "UNREADABLE" | "HEIC" | "NO_INK" | "TOO_LARGE"

	constructor(code: SignatureUploadError["code"], message: string) {
		super(message)
		this.name = "SignatureUploadError"
		this.code = code
	}
}

async function rasterizeImageElement(image: HTMLImageElement, maxEdge: number): Promise<PixelImage> {
	const srcW = image.naturalWidth || image.width
	const srcH = image.naturalHeight || image.height
	if (srcW < 1 || srcH < 1) throw new SignatureUploadError("UNREADABLE", "Could not read that signature image.")
	const scale = Math.min(1, maxEdge / Math.max(srcW, srcH))
	const width = Math.max(1, Math.round(srcW * scale))
	const height = Math.max(1, Math.round(srcH * scale))
	const canvas = document.createElement("canvas")
	canvas.width = width
	canvas.height = height
	const context = get2dContext(canvas)
	context.clearRect(0, 0, width, height)
	context.drawImage(image, 0, 0, width, height)
	const next = context.getImageData(0, 0, width, height)
	return { data: next.data, width: next.width, height: next.height }
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new Image()
		image.onload = () => resolve(image)
		image.onerror = () => reject(new SignatureUploadError("UNREADABLE", "Could not read that signature image."))
		image.src = src
	})
}

function readFileAsDataUrl(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader()
		reader.onload = () => {
			const result = reader.result
			if (typeof result === "string") resolve(result)
			else reject(new SignatureUploadError("UNREADABLE", "Could not read that signature image."))
		}
		reader.onerror = () => reject(new SignatureUploadError("UNREADABLE", "Could not read that signature image."))
		reader.readAsDataURL(file)
	})
}

/**
 * Load a PNG or JPG, cap the working raster to {@link SIGNATURE_PROCESS_MAX_EDGE},
 * and produce both a background-removed PNG and a "keep original" re-encode.
 * Re-encoding as PNG strips EXIF.
 */
export async function loadSignatureUpload(
	file: File,
	threshold: number = DEFAULT_INK_CONTRAST_THRESHOLD
): Promise<PreparedSignatureUpload> {
	if (!isAllowedSignatureImageFile(file)) {
		if (isHeicSignatureFile(file)) {
			throw new SignatureUploadError(
				"HEIC",
				"Photos from an iPhone are often HEIC, which browsers cannot display. Choose a PNG or JPG, or draw your signature instead."
			)
		}
		throw new SignatureUploadError("TYPE", "Please choose a PNG or JPG image")
	}
	if (file.size > SIGNATURE_UPLOAD_MAX_BYTES) {
		throw new SignatureUploadError(
			"SIZE",
			"That image is too large. Please choose a PNG or JPG up to 5 MB."
		)
	}

	let source: PixelImage
	try {
		const dataUrl = await readFileAsDataUrl(file)
		const image = await loadHtmlImage(dataUrl)
		source = await rasterizeImageElement(image, SIGNATURE_PROCESS_MAX_EDGE)
	} catch (error) {
		if (error instanceof SignatureUploadError) throw error
		if (isHeicSignatureFile(file)) {
			throw new SignatureUploadError(
				"HEIC",
				"Photos from an iPhone are often HEIC, which browsers cannot display. Choose a PNG or JPG, or draw your signature instead."
			)
		}
		throw new SignatureUploadError("UNREADABLE", "Could not read that signature image.")
	}

	const originalDataUrl = encodeTransparentPng(source)
	try {
		return { source, originalDataUrl, processedDataUrl: renderProcessedSignature(source, threshold) }
	} catch (error) {
		if (error instanceof Error && /no signature was found/i.test(error.message)) {
			return { source, originalDataUrl, processedDataUrl: null }
		}
		if (error instanceof Error && /too large/i.test(error.message)) {
			throw new SignatureUploadError("TOO_LARGE", error.message)
		}
		throw error
	}
}
