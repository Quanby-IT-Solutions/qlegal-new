import QRCode from "qrcode"

import {
	NOTARIAL_SEAL_ARTWORK_SRC,
	NOTARIAL_SEAL_DPI,
	NOTARIAL_SEAL_FONT_PX,
	NOTARIAL_SEAL_HEIGHT,
	NOTARIAL_SEAL_WIDTH,
	notarialSealCaptionLines,
	sealFont,
} from "./notarial-seal"

/** Inches on the 3 × 1.5 inch seal → pixels at {@link NOTARIAL_SEAL_DPI}. */
function inch(value: number): number {
	return Math.round(value * NOTARIAL_SEAL_DPI)
}

function loadImage(src: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new Image()
		image.onload = () => resolve(image)
		image.onerror = () => reject(new Error("Could not load the Supreme Court seal."))
		image.src = src
	})
}

function wrapToWidth(
	ctx: CanvasRenderingContext2D,
	text: string,
	maxWidth: number,
	weight: 400 | 700,
	size: number
): string[] {
	ctx.font = sealFont(weight, size)
	const words = text.split(/\s+/).filter(Boolean)
	if (words.length === 0) return [text]
	const lines: string[] = []
	let current = words[0] ?? ""
	for (const word of words.slice(1)) {
		const next = `${current} ${word}`
		if (ctx.measureText(next).width <= maxWidth) {
			current = next
			continue
		}
		lines.push(current)
		current = word
	}
	lines.push(current)
	return lines
}

/**
 * Official electronic notarial seal (A.M. No. 24-10-14-SC):
 * Supreme Court seal, ENP name, Roll No., the two office lines, and the QR code,
 * inside a 3 by 1.5 inch rule.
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
			margin: 0,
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

	const bodySize = Math.round(NOTARIAL_SEAL_FONT_PX)
	const captions = notarialSealCaptionLines(input.rollNumber)
	ctx.font = sealFont(400, bodySize)
	const textWidth = Math.ceil(
		Math.max(...captions.map(line => ctx.measureText(line).width)) + inch(0.04)
	)
	const pad = inch(0.04)
	const gap = inch(0.03)
	const side = canvas.width - pad * 2 - gap * 2 - textWidth
	const sealSize = Math.min(Math.round(side * 0.55), canvas.height - pad * 2)
	const qrSize = side - sealSize

	const sealX = pad
	const sealY = Math.round((canvas.height - sealSize) / 2)
	ctx.drawImage(seal, sealX, sealY, sealSize, sealSize)

	const qrX = canvas.width - pad - qrSize
	const qrY = Math.round((canvas.height - qrSize) / 2)
	ctx.drawImage(qr, qrX, qrY, qrSize, qrSize)

	const textCenter = sealX + sealSize + gap + textWidth / 2
	const nameLines = wrapToWidth(ctx, input.name, textWidth, 700, bodySize)
	const lineStep = Math.round(bodySize * 1.15)
	const blockHeight = (nameLines.length + captions.length) * lineStep
	let y = Math.round((canvas.height - blockHeight) / 2)

	ctx.fillStyle = "#111111"
	ctx.textBaseline = "top"
	ctx.textAlign = "center"
	ctx.font = sealFont(700, bodySize)
	for (const line of nameLines) {
		ctx.fillText(line, textCenter, y)
		y += lineStep
	}
	ctx.font = sealFont(400, bodySize)
	for (const line of captions) {
		ctx.fillText(line, textCenter, y)
		y += lineStep
	}

	const border = Math.max(2, Math.round(NOTARIAL_SEAL_DPI / 72))
	ctx.strokeStyle = "#111111"
	ctx.lineWidth = border
	ctx.strokeRect(border / 2, border / 2, canvas.width - border, canvas.height - border)

	return canvas
}
