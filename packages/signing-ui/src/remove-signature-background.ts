import { MAX_SIGNATURE_DATA_URL_LENGTH } from "@repo/qsign-contracts/signature-value"

import {
	analyzeSignaturePixels,
	DEFAULT_REMOVAL_STRENGTH,
	renderSignatureInk,
	type InkMode,
	type PixelImage,
	type SignatureAnalysis,
} from "./signature-keyer.js"

export {
	DEFAULT_REMOVAL_STRENGTH,
	MAX_REMOVAL_STRENGTH,
	MIN_REMOVAL_STRENGTH,
	type InkMode,
	type PixelImage,
	type SignatureAnalysis,
} from "./signature-keyer.js"

/** Matches the existing SignaturePad upload cap. */
export const SIGNATURE_UPLOAD_MAX_BYTES = 5 * 1024 * 1024

/** Longest edge used while keying, so a huge photo is not processed at full resolution. */
export const SIGNATURE_PROCESS_MAX_EDGE = 2000

/** Longest edge of the PNG we store and stamp, after cropping to ink. */
export const SIGNATURE_STORED_MAX_EDGE = 800

const MIN_STORED_EDGE = 64

export type PreparedSignatureUpload = {
	/** Raster capped to {@link SIGNATURE_PROCESS_MAX_EDGE}. */
	source: PixelImage
	/** Slider-independent keying state, cached so re-keying only redoes the mask. */
	analysis: SignatureAnalysis
	/** Resized and re-encoded, background left as-is. */
	originalDataUrl: string
	/** Keyed to a transparent PNG with flat ink, cropped, resized. Null when no ink was found. */
	processedDataUrl: string | null
}

export class SignatureUploadError extends Error {
	readonly code: "TYPE" | "SIZE" | "UNREADABLE" | "HEIC" | "NO_INK" | "TOO_LARGE"

	constructor(code: SignatureUploadError["code"], message: string) {
		super(message)
		this.name = "SignatureUploadError"
		this.code = code
	}
}

const UNREADABLE = "Could not read that signature image."
const TOO_LARGE = "That signature image is too large. Try a smaller or more tightly cropped file."
const HEIC_MESSAGE =
	"Photos from an iPhone are often HEIC, which browsers cannot display. Choose a PNG or JPG, or draw your signature instead."

function toImageData(image: PixelImage): ImageData {
	// Copy onto a fresh ArrayBuffer so the ImageData constructor's typings accept it.
	const data = new Uint8ClampedArray(image.data)
	if (typeof ImageData === "function") {
		return new ImageData(data, image.width, image.height)
	}
	return { ...image, data } as ImageData
}

function get2dContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
	const context = canvas.getContext("2d", { willReadFrequently: true })
	if (!context) throw new SignatureUploadError("UNREADABLE", UNREADABLE)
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
	get2dContext(source).putImageData(toImageData(image), 0, 0)

	const dest = document.createElement("canvas")
	dest.width = width
	dest.height = height
	const destCtx = get2dContext(dest)
	destCtx.clearRect(0, 0, width, height)
	destCtx.imageSmoothingQuality = "high"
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
 * Encode a PNG (transparency kept, no white fill), shrinking the longest side
 * until the data URL fits the contract limit. Re-encoding strips EXIF.
 */
export function encodeTransparentPng(
	image: PixelImage,
	options: { maxEdge?: number; maxDataUrlLength?: number } = {}
): string {
	const maxDataUrlLength = options.maxDataUrlLength ?? MAX_SIGNATURE_DATA_URL_LENGTH
	let maxEdge = options.maxEdge ?? SIGNATURE_STORED_MAX_EDGE
	let dataUrl = imageToPngDataUrl(scalePixelImage(image, maxEdge))
	while (dataUrl.length > maxDataUrlLength && maxEdge > MIN_STORED_EDGE) {
		maxEdge = Math.max(MIN_STORED_EDGE, Math.floor(maxEdge * 0.8))
		dataUrl = imageToPngDataUrl(scalePixelImage(image, maxEdge))
	}
	if (dataUrl.length > maxDataUrlLength) throw new SignatureUploadError("TOO_LARGE", TOO_LARGE)
	if (!dataUrl.startsWith("data:image/png;base64,")) throw new SignatureUploadError("UNREADABLE", UNREADABLE)
	return dataUrl
}

/**
 * Key an analysed upload at a removal strength (0-100) and ink colour.
 * Null when no ink survives at that strength.
 */
export function renderProcessedSignature(
	analysis: SignatureAnalysis,
	strength: number = DEFAULT_REMOVAL_STRENGTH,
	ink: InkMode = "auto"
): string | null {
	const keyed = renderSignatureInk(analysis, strength, ink)
	return keyed ? encodeTransparentPng(keyed.image) : null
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

/** Decode at most {@link SIGNATURE_PROCESS_MAX_EDGE} on the longest side, read from natural size first. */
async function rasterizeImageElement(image: HTMLImageElement, maxEdge: number): Promise<PixelImage> {
	const srcW = image.naturalWidth || image.width
	const srcH = image.naturalHeight || image.height
	if (srcW < 1 || srcH < 1) throw new SignatureUploadError("UNREADABLE", UNREADABLE)
	const scale = Math.min(1, maxEdge / Math.max(srcW, srcH))
	const width = Math.max(1, Math.round(srcW * scale))
	const height = Math.max(1, Math.round(srcH * scale))
	const canvas = document.createElement("canvas")
	canvas.width = width
	canvas.height = height
	const context = get2dContext(canvas)
	context.clearRect(0, 0, width, height)
	context.imageSmoothingQuality = "high"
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

/** Let the busy state paint before the synchronous keying work starts. */
function nextFrame(): Promise<void> {
	return new Promise(resolve => {
		if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => resolve())
		else setTimeout(resolve, 0)
	})
}

/**
 * Load a PNG or JPG, cap the working raster to {@link SIGNATURE_PROCESS_MAX_EDGE},
 * analyse it once, and produce both a background-removed PNG and a "keep
 * original" re-encode. Re-encoding as PNG strips EXIF.
 */
export async function loadSignatureUpload(
	file: File,
	strength: number = DEFAULT_REMOVAL_STRENGTH,
	ink: InkMode = "auto"
): Promise<PreparedSignatureUpload> {
	if (!isAllowedSignatureImageFile(file)) {
		if (isHeicSignatureFile(file)) throw new SignatureUploadError("HEIC", HEIC_MESSAGE)
		throw new SignatureUploadError("TYPE", "Please choose a PNG or JPG image")
	}
	if (file.size > SIGNATURE_UPLOAD_MAX_BYTES) {
		throw new SignatureUploadError("SIZE", "That image is too large. Please choose a PNG or JPG up to 5 MB.")
	}

	let source: PixelImage
	try {
		const dataUrl = await readFileAsDataUrl(file)
		const image = await loadHtmlImage(dataUrl)
		source = await rasterizeImageElement(image, SIGNATURE_PROCESS_MAX_EDGE)
	} catch (error) {
		if (error instanceof SignatureUploadError && error.code !== "UNREADABLE") throw error
		if (isHeicSignatureFile(file)) throw new SignatureUploadError("HEIC", HEIC_MESSAGE)
		throw new SignatureUploadError("UNREADABLE", UNREADABLE)
	}

	await nextFrame()
	const analysis = analyzeSignaturePixels(source)
	const originalDataUrl = encodeTransparentPng(source)
	const processedDataUrl = renderProcessedSignature(analysis, strength, ink)
	return { source, analysis, originalDataUrl, processedDataUrl }
}
