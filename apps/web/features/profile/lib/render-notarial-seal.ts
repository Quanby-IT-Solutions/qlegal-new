import QRCode from "qrcode"

import {
	NOTARIAL_SEAL_ARTWORK_SRC,
	NOTARIAL_SEAL_HEIGHT,
	NOTARIAL_SEAL_SCALE,
	NOTARIAL_SEAL_WIDTH,
	notarialSealCaptionLines,
	sealFont,
} from "./notarial-seal"

/** Sample-pixel coordinate → download pixels. */
function px(samplePx: number): number {
	return Math.round(samplePx * NOTARIAL_SEAL_SCALE)
}

function loadImage(src: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new Image()
		image.onload = () => resolve(image)
		image.onerror = () => reject(new Error("Could not load the Supreme Court seal."))
		image.src = src
	})
}

function fontSizeToFit(
	ctx: CanvasRenderingContext2D,
	lines: string[],
	weight: 400 | 700,
	start: number,
	maxWidth: number,
	min: number
): number {
	let size = start
	while (size > min) {
		ctx.font = sealFont(weight, size)
		if (lines.every(line => ctx.measureText(line).width <= maxWidth)) return size
		size -= 2
	}
	return size
}

/**
 * White letterhead strip measured from the 357×101 sample:
 * seal at (12, 20) size 65, name at (124, 27) in 14px bold,
 * three 10px lines starting at y=44 with a 15px step, QR at (295, 27) size 51.
 */
export async function renderNotarialSeal(input: {
	name: string
	rollNumber: string
	verifyUrl: string
}): Promise<HTMLCanvasElement> {
	const [seal, qrDataUrl] = await Promise.all([
		loadImage(NOTARIAL_SEAL_ARTWORK_SRC),
		QRCode.toDataURL(input.verifyUrl, {
			width: 900,
			margin: 1,
			errorCorrectionLevel: "M",
			color: { dark: "#111111", light: "#ffffff" },
		}),
	])
	const qr = await loadImage(qrDataUrl)

	const canvas = document.createElement("canvas")
	canvas.width = NOTARIAL_SEAL_WIDTH
	canvas.height = NOTARIAL_SEAL_HEIGHT
	const ctx = canvas.getContext("2d")
	if (!ctx) throw new Error("Could not prepare the seal image.")

	ctx.imageSmoothingEnabled = true
	ctx.imageSmoothingQuality = "high"
	ctx.fillStyle = "#ffffff"
	ctx.fillRect(0, 0, canvas.width, canvas.height)

	const sealSize = px(65)
	ctx.drawImage(seal, px(12), px(20), sealSize, sealSize)

	const qrSize = px(51)
	const qrX = px(295)
	ctx.drawImage(qr, qrX, px(27), qrSize, qrSize)

	const textX = px(124)
	const maxWidth = qrX - px(16) - textX
	const captions = notarialSealCaptionLines(input.rollNumber)
	const nameSize = fontSizeToFit(ctx, [input.name], 700, px(14), maxWidth, px(10))
	const bodySize = fontSizeToFit(ctx, captions, 400, px(10), maxWidth, px(8))

	ctx.fillStyle = "#111111"
	ctx.textBaseline = "top"
	ctx.font = sealFont(700, nameSize)
	ctx.fillText(input.name, textX, px(27))
	ctx.font = sealFont(400, bodySize)
	let y = px(44)
	const step = px(15)
	for (const line of captions) {
		ctx.fillText(line, textX, y)
		y += step
	}

	return canvas
}
