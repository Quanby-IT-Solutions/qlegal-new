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

/** True when the image has enough ink pixels to show as a signature. */
export function imageDataHasVisibleInk(imageData: ImageData, minPixels = 32): boolean {
	const { data, width, height } = imageData
	const bg = sampleBackgroundRgb(data, width, height)
	const bgLum = luminance(bg[0], bg[1], bg[2])
	const isDarkBackground = bgLum < 140
	const threshold = 14
	let count = 0

	for (let i = 0; i < data.length; i += 4) {
		const alpha = data[i + 3] ?? 0
		if (alpha < 40) continue
		const r = data[i] ?? 255
		const g = data[i + 1] ?? 255
		const b = data[i + 2] ?? 255
		const lum = luminance(r, g, b)
		const contrast = isDarkBackground ? lum - bgLum : bgLum - lum
		const hasInk = contrast >= threshold || r + g + b < 720
		if (!hasInk) continue
		count++
		if (count >= minPixels) return true
	}

	return false
}

function normalizeImageData(imageData: ImageData): ImageData {
	const { data, width, height } = imageData
	const bg = sampleBackgroundRgb(data, width, height)
	const bgLum = luminance(bg[0], bg[1], bg[2])
	const isDarkBackground = bgLum < 140
	const threshold = 14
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
