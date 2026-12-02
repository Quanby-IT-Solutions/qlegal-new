const FONT_FAMILY = '"Times New Roman", Times, "Liberation Serif", serif'

/**
 * Rasterize a typed signature name to a PNG data URL for ENB book storage.
 * Uses the same serif style as the ceremony Type tab; the book only embeds images.
 */
export function renderTypedSignatureImage(text: string): string | null {
	const trimmed = text.trim()
	if (!trimmed) return null
	if (typeof document === "undefined") return null

	const width = 1200
	const height = 360
	const canvas = document.createElement("canvas")
	canvas.width = width
	canvas.height = height
	const ctx = canvas.getContext("2d")
	if (!ctx) return null

	ctx.fillStyle = "#ffffff"
	ctx.fillRect(0, 0, width, height)
	ctx.fillStyle = "#111111"
	ctx.textAlign = "center"
	ctx.textBaseline = "middle"

	let fontSize = 96
	ctx.font = `600 ${fontSize}px ${FONT_FAMILY}`
	while (fontSize > 24 && ctx.measureText(trimmed).width > width - 80) {
		fontSize -= 4
		ctx.font = `600 ${fontSize}px ${FONT_FAMILY}`
	}
	ctx.fillText(trimmed, width / 2, height / 2)

	const dataUrl = canvas.toDataURL("image/png")
	return dataUrl.startsWith("data:image/png") ? dataUrl : null
}
