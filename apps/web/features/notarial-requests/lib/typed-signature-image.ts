/**
 * A typed e-signature as a transparent PNG data URL, so a typed name goes on the letter the
 * same way a drawn or uploaded mark does (the letter PDF and the preview both draw an image).
 * Returns null when there is no text or no canvas (server render, very old browsers).
 */
export function typedSignatureDataUrl(text: string): string | null {
	const name = text.trim()
	if (!name || typeof document === "undefined") return null
	const canvas = document.createElement("canvas")
	const context = canvas.getContext("2d")
	if (!context) return null
	const fontSize = 56
	const font = `italic ${fontSize}px "Brush Script MT", "Segoe Script", "Snell Roundhand", cursive, serif`
	context.font = font
	const width = Math.min(Math.max(Math.ceil(context.measureText(name).width) + 24, 120), 900)
	canvas.width = width
	canvas.height = Math.round(fontSize * 1.6)
	// Resizing resets the context state.
	context.font = font
	context.fillStyle = "#000"
	context.textBaseline = "middle"
	context.fillText(name, 12, canvas.height / 2, width - 24)
	const url = canvas.toDataURL("image/png")
	return url.startsWith("data:image/png;base64,") ? url : null
}
