/**
 * A real, solid-black RGBA PNG of an exact pixel size, as a data URL.
 *
 * Specs that check where a signature lands need an image whose aspect ratio
 * they control; the 1x1 fixture can only ever be square. pdf-lib parses this
 * the same way it parses a signature captured in the browser.
 */
import { crc32, deflateSync } from "node:zlib"

export function solidPngDataUrl(width: number, height: number): string {
	const stride = 1 + width * 4
	const raw = Buffer.alloc(height * stride)
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) raw[y * stride + 1 + x * 4 + 3] = 255
	}
	const ihdr = Buffer.alloc(13)
	ihdr.writeUInt32BE(width, 0)
	ihdr.writeUInt32BE(height, 4)
	ihdr[8] = 8
	ihdr[9] = 6
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type), data])
		const out = Buffer.alloc(12 + data.length)
		out.writeUInt32BE(data.length, 0)
		body.copy(out, 4)
		out.writeUInt32BE(crc32(body), 8 + data.length)
		return out
	}
	const bytes = Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", ihdr),
		chunk("IDAT", deflateSync(raw)),
		chunk("IEND", Buffer.alloc(0)),
	])
	return `data:image/png;base64,${bytes.toString("base64")}`
}
