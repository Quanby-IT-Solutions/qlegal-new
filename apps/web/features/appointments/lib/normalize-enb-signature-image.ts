function luminance(r: number, g: number, b: number): number {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function sampleBackgroundRgb(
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

function cloneImageData(imageData: ImageData): ImageData {
	return new ImageData(new Uint8ClampedArray(imageData.data), imageData.width, imageData.height)
}

const INK_CONTRAST_THRESHOLD = 14

function pixelIsInk(
	data: Uint8ClampedArray,
	index: number,
	bgLum: number,
	isDarkBackground: boolean
): boolean {
	const alpha = data[index + 3] ?? 0
	if (alpha < 40) return false
	const r = data[index] ?? 255
	const g = data[index + 1] ?? 255
	const b = data[index + 2] ?? 255
	const lum = luminance(r, g, b)
	const contrast = isDarkBackground ? lum - bgLum : bgLum - lum
	return contrast >= INK_CONTRAST_THRESHOLD || r + g + b < 720
}

/** True when the image has enough ink pixels to show as a signature. */
export function imageDataHasVisibleInk(imageData: ImageData, minPixels = 32): boolean {
	const { data, width, height } = imageData
	const bg = sampleBackgroundRgb(data, width, height)
	const bgLum = luminance(bg[0], bg[1], bg[2])
	const isDarkBackground = bgLum < 140
	let count = 0

	for (let i = 0; i < data.length; i += 4) {
		if (!pixelIsInk(data, i, bgLum, isDarkBackground)) continue
		count++
		if (count >= minPixels) return true
	}

	return false
}

export type InkBounds = { x: number; y: number; width: number; height: number }

/** Bounds of the ink, expanded by padding and clamped to the image. */
export function inkBounds(imageData: ImageData, padding = 8): InkBounds | null {
	const { data, width, height } = imageData
	const bg = sampleBackgroundRgb(data, width, height)
	const bgLum = luminance(bg[0], bg[1], bg[2])
	const isDarkBackground = bgLum < 140
	let minX = width
	let minY = height
	let maxX = -1
	let maxY = -1

	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			if (!pixelIsInk(data, (y * width + x) * 4, bgLum, isDarkBackground)) continue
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

function normalizeImageData(imageData: ImageData): ImageData {
	const { data, width, height } = imageData
	const bg = sampleBackgroundRgb(data, width, height)
	const bgLum = luminance(bg[0], bg[1], bg[2])
	const isDarkBackground = bgLum < 140
	const threshold = INK_CONTRAST_THRESHOLD
	const scale = 8

	for (let i = 0; i < data.length; i += 4) {
		const alpha = data[i + 3] ?? 255
		if (alpha < 16) {
			data[i] = 255
			data[i + 1] = 255
			data[i + 2] = 255
			data[i + 3] = 255
			continue
		}

		const r = data[i] ?? 0
		const g = data[i + 1] ?? 0
		const b = data[i + 2] ?? 0
		const lum = luminance(r, g, b)
		const contrast = isDarkBackground ? lum - bgLum : bgLum - lum

		if (contrast < threshold) {
			data[i] = 255
			data[i + 1] = 255
			data[i + 2] = 255
			data[i + 3] = 255
			continue
		}

		const inkAlpha = Math.min(255, Math.round((contrast - threshold) * scale))
		data[i] = 0
		data[i + 1] = 0
		data[i + 2] = 0
		data[i + 3] = inkAlpha
	}

	return imageData
}

function imageDataToDataUrl(imageData: ImageData): string | null {
	const canvas = document.createElement("canvas")
	canvas.width = imageData.width
	canvas.height = imageData.height
	const ctx = canvas.getContext("2d")
	if (!ctx) return null

	ctx.fillStyle = "#ffffff"
	ctx.fillRect(0, 0, canvas.width, canvas.height)
	ctx.putImageData(imageData, 0, 0)
	return canvas.toDataURL("image/png")
}

function loadImageDataFromImage(img: HTMLImageElement): ImageData | null {
	const width = img.naturalWidth || img.width
	const height = img.naturalHeight || img.height
	if (width < 1 || height < 1) return null

	const source = document.createElement("canvas")
	source.width = width
	source.height = height
	const sourceCtx = source.getContext("2d")
	if (!sourceCtx) return null

	sourceCtx.drawImage(img, 0, 0)
	return sourceCtx.getImageData(0, 0, width, height)
}

function toDataUrl(dataUrl: string): string {
	return dataUrl.startsWith("data:") ? dataUrl : `data:image/png;base64,${dataUrl}`
}

/** Convert any pad capture (light/dark theme) to archival black ink on white. */
export function normalizeEnbSignatureCanvas(canvas: HTMLCanvasElement): string | null {
	const width = canvas.width
	const height = canvas.height
	if (width < 1 || height < 1) return null

	const ctx = canvas.getContext("2d")
	if (!ctx) return null

	const imageData = ctx.getImageData(0, 0, width, height)
	const normalized = normalizeImageData(cloneImageData(imageData))
	const dataUrl = imageDataToDataUrl(normalized)
	if (!dataUrl || !imageDataHasVisibleInk(normalized)) return null
	return dataUrl
}

/** Convert any pad capture (light/dark theme) to archival black ink on white. */
export function normalizeEnbSignatureImage(img: HTMLImageElement): string | null {
	const imageData = loadImageDataFromImage(img)
	if (!imageData) return null

	const normalized = normalizeImageData(cloneImageData(imageData))
	const dataUrl = imageDataToDataUrl(normalized)
	if (!dataUrl || !imageDataHasVisibleInk(normalized)) return null
	return dataUrl
}

/** Best-effort display URL: normalize when helpful, keep raw when normalization would blank ink. */
export function prepareEnbSignatureForDisplay(dataUrl: string): Promise<string> {
	const raw = toDataUrl(dataUrl)

	return new Promise(resolve => {
		const img = new Image()
		img.onload = () => {
			const imageData = loadImageDataFromImage(img)
			if (!imageData) {
				resolve(raw)
				return
			}

			const normalized = normalizeImageData(cloneImageData(imageData))
			const normalizedUrl = imageDataToDataUrl(normalized)
			if (normalizedUrl && imageDataHasVisibleInk(normalized)) {
				resolve(normalizedUrl)
				return
			}

			if (imageDataHasVisibleInk(imageData)) {
				resolve(raw)
				return
			}

			resolve(normalizedUrl ?? raw)
		}
		img.onerror = () => resolve(raw)
		img.src = raw
	})
}

export function normalizeEnbSignatureDataUrl(dataUrl: string): Promise<string> {
	return prepareEnbSignatureForDisplay(dataUrl)
}

/** Matches `SaveEnpLedgerSignatureSchema` in @repo/contracts. */
const LEDGER_SIGNATURE_MAX_DATA_URL = 600_000
const UPLOAD_PROCESS_MAX_EDGE = 2_000
const UPLOAD_STORED_MAX_EDGE = 800
const UPLOAD_INK_PADDING = 8

const ACCEPTED_SIGNATURE_TYPES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp"])

function cropImageData(imageData: ImageData, bounds: InkBounds): ImageData {
	const cropped = new ImageData(bounds.width, bounds.height)
	for (let y = 0; y < bounds.height; y++) {
		const srcStart = ((bounds.y + y) * imageData.width + bounds.x) * 4
		cropped.data.set(
			imageData.data.subarray(srcStart, srcStart + bounds.width * 4),
			y * bounds.width * 4
		)
	}
	return cropped
}

function scaleImageData(imageData: ImageData, maxEdge: number): ImageData {
	const longest = Math.max(imageData.width, imageData.height)
	if (longest === maxEdge || longest < 1) return imageData
	const scale = maxEdge / longest
	const width = Math.max(1, Math.round(imageData.width * scale))
	const height = Math.max(1, Math.round(imageData.height * scale))
	const source = document.createElement("canvas")
	source.width = imageData.width
	source.height = imageData.height
	const sourceCtx = source.getContext("2d")
	if (!sourceCtx) return imageData
	sourceCtx.putImageData(imageData, 0, 0)

	const dest = document.createElement("canvas")
	dest.width = width
	dest.height = height
	const destCtx = dest.getContext("2d")
	if (!destCtx) return imageData
	destCtx.fillStyle = "#ffffff"
	destCtx.fillRect(0, 0, width, height)
	destCtx.drawImage(source, 0, 0, width, height)
	return destCtx.getImageData(0, 0, width, height)
}

function drawImageToMaxEdge(img: HTMLImageElement, maxEdge: number): ImageData | null {
	const srcW = img.naturalWidth || img.width
	const srcH = img.naturalHeight || img.height
	if (srcW < 1 || srcH < 1) return null
	const scale = Math.min(1, maxEdge / Math.max(srcW, srcH))
	const width = Math.max(1, Math.round(srcW * scale))
	const height = Math.max(1, Math.round(srcH * scale))
	const canvas = document.createElement("canvas")
	canvas.width = width
	canvas.height = height
	const ctx = canvas.getContext("2d")
	if (!ctx) return null
	ctx.fillStyle = "#ffffff"
	ctx.fillRect(0, 0, width, height)
	ctx.drawImage(img, 0, 0, width, height)
	return ctx.getImageData(0, 0, width, height)
}

function flattenToBlackOnWhite(imageData: ImageData): ImageData {
	const out = cloneImageData(imageData)
	const { data } = out
	for (let i = 0; i < data.length; i += 4) {
		const alpha = data[i + 3] ?? 0
		const lum = luminance(data[i] ?? 255, data[i + 1] ?? 255, data[i + 2] ?? 255)
		const ink = alpha >= 40 && lum < 200
		const value = ink ? 0 : 255
		data[i] = value
		data[i + 1] = value
		data[i + 2] = value
		data[i + 3] = 255
	}
	return out
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const img = new Image()
		img.onload = () => resolve(img)
		img.onerror = () => reject(new Error("Could not read that signature image."))
		img.src = src
	})
}

function readFileAsDataUrl(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader()
		reader.onload = () => {
			if (typeof reader.result === "string") resolve(reader.result)
			else reject(new Error("Could not read that signature image."))
		}
		reader.onerror = () => reject(new Error("Could not read that signature image."))
		reader.readAsDataURL(file)
	})
}

function isSignatureImageFile(file: File): boolean {
	if (ACCEPTED_SIGNATURE_TYPES.has(file.type)) return true
	return /\.(png|jpe?g|webp)$/i.test(file.name)
}

/**
 * Turn an uploaded signature into the PNG stored on the notarial register.
 * Crops to the ink so a scan with blank paper still fills the signature box,
 * then scales the longest side to 800px. The monthly book PDF only shrinks
 * images, so this size is what lets the ink fill that box.
 */
export async function prepareUploadedLedgerSignature(file: File): Promise<string> {
	if (!isSignatureImageFile(file)) {
		throw new Error("Upload a PNG, JPEG, or WebP image of your signature.")
	}

	const raw = await readFileAsDataUrl(file)
	const img = await loadHtmlImage(raw)
	const raster = drawImageToMaxEdge(img, UPLOAD_PROCESS_MAX_EDGE)
	if (!raster) throw new Error("Could not read that signature image.")

	const normalized = normalizeImageData(cloneImageData(raster))
	if (!imageDataHasVisibleInk(normalized)) {
		throw new Error("No signature was found in that image.")
	}

	const bounds = inkBounds(normalized, UPLOAD_INK_PADDING)
	const cropped = bounds ? cropImageData(normalized, bounds) : normalized
	const fitted = scaleImageData(cropped, UPLOAD_STORED_MAX_EDGE)
	const archival = flattenToBlackOnWhite(fitted)
	const png = imageDataToDataUrl(archival)
	if (!png?.startsWith("data:image/png;base64,") || !imageDataHasVisibleInk(archival)) {
		throw new Error("No signature was found in that image.")
	}
	if (png.length > LEDGER_SIGNATURE_MAX_DATA_URL) {
		throw new Error("That signature image is too large. Try a smaller file.")
	}
	return png
}
