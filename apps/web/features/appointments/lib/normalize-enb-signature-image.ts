function sampleBackgroundRgb(
	data: Uint8ClampedArray,
	width: number,
	height: number
): [number, number, number] {
	const points: Array<[number, number]> = [
		[0, 0],
		[width - 1, 0],
		[0, height - 1],
		[width - 1, height - 1],
		[Math.floor(width / 2), 0],
		[0, Math.floor(height / 2)],
	]
	let rSum = 0
	let gSum = 0
	let bSum = 0
	for (const [x, y] of points) {
		const i = (y * width + x) * 4
		rSum += data[i] ?? 255
		gSum += data[i + 1] ?? 255
		bSum += data[i + 2] ?? 255
	}
	const n = points.length
	return [rSum / n, gSum / n, bSum / n]
}

function colorDistance(
	r: number,
	g: number,
	b: number,
	bg: [number, number, number]
): number {
	return Math.max(Math.abs(r - bg[0]), Math.abs(g - bg[1]), Math.abs(b - bg[2]))
}

function normalizeImageData(imageData: ImageData): ImageData {
	const { data, width, height } = imageData
	const bg = sampleBackgroundRgb(data, width, height)
	const threshold = 18
	const scale = 12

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
		const diff = colorDistance(r, g, b, bg)

		if (diff < threshold) {
			data[i] = 255
			data[i + 1] = 255
			data[i + 2] = 255
			data[i + 3] = 255
			continue
		}

		const inkAlpha = Math.min(255, Math.round((diff - threshold) * scale))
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

/** Convert any pad capture (light/dark theme) to archival black ink on white. */
export function normalizeEnbSignatureCanvas(canvas: HTMLCanvasElement): string | null {
	const width = canvas.width
	const height = canvas.height
	if (width < 1 || height < 1) return null

	const ctx = canvas.getContext("2d")
	if (!ctx) return null

	const imageData = ctx.getImageData(0, 0, width, height)
	return imageDataToDataUrl(normalizeImageData(imageData))
}

/** Convert any pad capture (light/dark theme) to archival black ink on white. */
export function normalizeEnbSignatureImage(img: HTMLImageElement): string | null {
	const width = img.naturalWidth || img.width
	const height = img.naturalHeight || img.height
	if (width < 1 || height < 1) return null

	const source = document.createElement("canvas")
	source.width = width
	source.height = height
	const sourceCtx = source.getContext("2d")
	if (!sourceCtx) return null

	sourceCtx.drawImage(img, 0, 0)
	const imageData = sourceCtx.getImageData(0, 0, width, height)
	return imageDataToDataUrl(normalizeImageData(imageData))
}

export function normalizeEnbSignatureDataUrl(dataUrl: string): Promise<string> {
	return new Promise(resolve => {
		const img = new Image()
		img.onload = () => {
			resolve(normalizeEnbSignatureImage(img) ?? dataUrl)
		}
		img.onerror = () => resolve(dataUrl)
		img.src = dataUrl.startsWith("data:") ? dataUrl : `data:image/png;base64,${dataUrl}`
	})
}
